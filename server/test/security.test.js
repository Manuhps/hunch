/**
 * Testes de segurança do servidor Hunch:
 * - bloqueio de ficheiros ocultos e código-fonte (.git, .env, server/src);
 * - cabeçalhos HTTP de segurança (incluindo CSP, HSTS e ausência de X-Powered-By);
 * - rate limiting HTTP e Socket.IO, limite global de salas e limite de ligações por IP;
 * - validação de payloads malformados / prototype pollution e controlo de origem (CORS);
 * - proteção contra forjamento de ações de anfitrião ou apresentador.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as createClient } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { isOriginAllowed, sanitizePayload } from '../src/security.js';

/** Arranca uma instância temporária da aplicação numa porta livre. */
async function startServer(overrides = {}) {
  const config = { ...loadConfig({}), drawMs: 20, answerMs: 500, wrongFeedbackMs: 50, ...overrides };
  const instance = createApp({ config });
  await new Promise((resolve) => instance.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = instance.httpServer.address();
  const url = 'http://127.0.0.1:' + port;
  return { ...instance, url, port };
}

/** Liga um cliente Socket.IO e espera pela ligação. */
function connect(url, opts = {}) {
  return new Promise((resolve, reject) => {
    const s = createClient(url, { transports: ['websocket'], reconnection: false, ...opts });
    s.once('connect', () => resolve(s));
    s.once('connect_error', (err) => reject(err));
  });
}

/** Emite um evento Socket.IO e devolve o ack como Promise. */
function emit(socket, event, payload) {
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}

test('nunca expõe .git, .env, package.json nem código-fonte do servidor', async () => {
  const srv = await startServer();
  try {
    for (const path of ['/.git/HEAD', '/.env', '/package.json', '/server/src/index.js', '/%2eenv', '/assets/.env']) {
      const res = await fetch(srv.url + path);
      assert.equal(res.status, 404, 'caminho sensível devia dar 404: ' + path);
    }
  } finally {
    srv.close();
  }
});

test('envia cabeçalhos HTTP de segurança, omite X-Powered-By e ativa HSTS em HTTPS', async () => {
  const srv = await startServer();
  try {
    const res = await fetch(srv.url + '/api/health', {
      headers: { 'X-Forwarded-Proto': 'https' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
    assert.match(res.headers.get('permissions-policy') || '', /camera=()/);
    assert.match(res.headers.get('content-security-policy') || '', /default-src 'self'/);
    assert.match(res.headers.get('strict-transport-security') || '', /max-age=31536000/);
  } finally {
    srv.close();
  }
});

test('aplica rate limit HTTP por IP e devolve 429 com Retry-After', async () => {
  const srv = await startServer({ httpRateLimitMax: 3, httpRateLimitWindowMs: 60_000 });
  try {
    for (let i = 0; i < 3; i++) {
      const r = await fetch(srv.url + '/api/health');
      assert.equal(r.status, 200);
    }
    const blocked = await fetch(srv.url + '/api/health');
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
  } finally {
    srv.close();
  }
});

test('controlo de origem (CORS) aceita same-origin e localhost e rejeita origens externas', () => {
  assert.equal(isOriginAllowed(undefined, 'hunch-fpz3.onrender.com', []), true);
  assert.equal(isOriginAllowed('https://hunch-fpz3.onrender.com', 'hunch-fpz3.onrender.com', []), true);
  assert.equal(isOriginAllowed('http://localhost:5173', 'localhost:3000', []), true);
  assert.equal(isOriginAllowed('https://site-malicioso.exemplo', 'hunch-fpz3.onrender.com', []), false);
  assert.equal(
    isOriginAllowed('https://parceiro.exemplo', 'hunch-fpz3.onrender.com', ['https://parceiro.exemplo']),
    true,
  );
  assert.equal(isOriginAllowed('not-a-url', 'hunch-fpz3.onrender.com', []), false);
});

test('sanitizePayload rejeita arrays, tipos primitivos e chaves perigosas', () => {
  assert.throws(() => sanitizePayload(['a']), { code: 'INVALID_PAYLOAD' });
  assert.throws(() => sanitizePayload('texto'), { code: 'INVALID_PAYLOAD' });
  assert.throws(() => sanitizePayload(JSON.parse('{"__proto__":{"admin":true}}')), { code: 'INVALID_PAYLOAD' });
  assert.throws(() => sanitizePayload({ constructor: {} }), { code: 'INVALID_PAYLOAD' });
  assert.deepEqual(Object.keys(sanitizePayload(null)), []);
});

test('limita criação de salas por IP, limite global de salas e payloads malformados no Socket.IO', async () => {
  const srv = await startServer({
    createRoomRateLimitMax: 3,
    createRoomRateLimitWindowMs: 60_000,
    maxRooms: 3,
  });
  const s = await connect(srv.url);
  try {
    // Payloads malformados são rejeitados sem derrubar o servidor.
    const badArr = await emit(s, 'room:create', ['Ana']);
    assert.equal(badArr.ok, false);
    assert.equal(badArr.code, 'INVALID_PAYLOAD');

    const giantName = await emit(s, 'room:create', { name: 'A'.repeat(200) });
    assert.equal(giantName.ok, false);
    assert.equal(giantName.code, 'INVALID_NAME');

    // 2 criações válidas passam; a 3.ª no mesmo minuto é barrada pelo rate limit.
    const c1 = await emit(s, 'room:create', { name: 'Ana' });
    const c2 = await emit(s, 'room:create', { name: 'Ana' });
    const c3 = await emit(s, 'room:create', { name: 'Ana' });
    assert.equal(c1.ok, true);
    assert.equal(c2.ok, true);
    assert.equal(c3.ok, false);
    assert.equal(c3.code, 'RATE_LIMITED');
  } finally {
    s.disconnect();
    srv.close();
  }

  // Testar também o limite global de salas ativas (maxRooms = 1).
  const srvFull = await startServer({ maxRooms: 1, createRoomRateLimitMax: 10 });
  const s2 = await connect(srvFull.url);
  try {
    const r1 = await emit(s2, 'room:create', { name: 'Ana' });
    const r2 = await emit(s2, 'room:create', { name: 'Bruno' });
    assert.equal(r1.ok, true);
    assert.equal(r2.ok, false);
    assert.equal(r2.code, 'SERVER_FULL');
  } finally {
    s2.disconnect();
    srvFull.close();
  }
});

test('limita ligações simultâneas por IP no Socket.IO', async () => {
  const srv = await startServer({ maxConnectionsPerIp: 2 });
  const s1 = await connect(srv.url);
  const s2 = await connect(srv.url);
  try {
    await assert.rejects(() => connect(srv.url), /Demasiadas ligações/);
  } finally {
    s1.disconnect();
    s2.disconnect();
    srv.close();
  }
});

test('jogador comum não consegue forjar ações de anfitrião nem de apresentador', async () => {
  const srv = await startServer();
  const host = await connect(srv.url);
  const guest = await connect(srv.url);
  try {
    const created = await emit(host, 'room:create', { name: 'Ana' });
    assert.equal(created.ok, true);
    const joined = await emit(guest, 'room:join', { code: created.code, name: 'Bruno' });
    assert.equal(joined.ok, true);

    // Convidado tenta mudar o tema e começar a partida -> ambos têm de falhar.
    const setTheme = await emit(guest, 'room:setTheme', { theme: 'ciencia' });
    assert.equal(setTheme.ok, false);
    const startGuest = await emit(guest, 'match:start', {});
    assert.equal(startGuest.ok, false);

    // Ambos ficam prontos e o anfitrião inicia a partida.
    await emit(host, 'player:ready', { ready: true });
    await emit(guest, 'player:ready', { ready: true });
    const started = await emit(host, 'match:start', {});
    assert.equal(started.ok, true);

    // Esperar pelo fim do sorteio (drawMs = 20 ms) e identificar quem NÃO é o apresentador.
    await new Promise((r) => setTimeout(r, 60));
    const room = srv.manager.get(created.code);
    const presenterSocket = room.presenterId === created.playerId ? host : guest;
    const playerSocket = room.presenterId === created.playerId ? guest : host;

    // Jogador comum tenta abrir botões -> recusado.
    const badOpen = await emit(playerSocket, 'buzz:open', {});
    assert.equal(badOpen.ok, false);

    // Apresentador abre botões e jogador carrega no buzz.
    const opened = await emit(presenterSocket, 'buzz:open', {});
    assert.equal(opened.ok, true);
    const buzzed = await emit(playerSocket, 'buzz:press', {});
    assert.equal(buzzed.ok, true);
    assert.equal(buzzed.won, true);

    // Jogador comum tenta avaliar a própria resposta como Correta -> recusado!
    const forgedJudge = await emit(playerSocket, 'answer:judge', { correct: true });
    assert.equal(forgedJudge.ok, false);
  } finally {
    host.disconnect();
    guest.disconnect();
    srv.close();
  }
});
