/**
 * Testes dos baralhos personalizados que não precisam de PostgreSQL:
 * validação do payload, formato do código, hash do token, 503 sem pool,
 * JSON malformado, Authorization Bearer e rate limit de escrita.
 * Os testes de integração com a base estão em deckRepository.test.js.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import {
  generateDeckCode,
  generateEditToken,
  hashEditToken,
  hashesEqual,
  isValidDeckCode,
} from '../src/db/deckRepository.js';
import { openPersistentPool } from '../src/db/bankRepository.js';
import { readBearerToken, validateDeckPayload } from '../src/decksRouter.js';

/** Payload mínimo válido para criar ou editar um baralho. */
function validDeck(overrides = {}) {
  return {
    name: 'Baralho de teste',
    questions: [
      {
        prompt: 'Qual é a capital de Portugal?',
        answer: 'Lisboa',
        difficulty: 'facil',
        hints: ['Fica na Europa.', 'Fica junto ao Tejo.', 'Começa por L e tem 6 letras.'],
      },
    ],
    ...overrides,
  };
}

/** Arranca a app numa porta livre. pool pode ser null, um objeto falso ou um Pool real. */
async function startServer({ pool = null, config: extra = {} } = {}) {
  const config = { ...loadConfig({}), ...extra };
  const instance = createApp({ config, pool });
  await new Promise((resolve) => instance.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = instance.httpServer.address();
  return { ...instance, url: 'http://127.0.0.1:' + port };
}

async function stopServer(srv) {
  await Promise.resolve(srv.close());
  await new Promise((resolve) => srv.httpServer.close(resolve));
}

test('generateDeckCode gera 8 caracteres sem 0/O/1/I e no formato aceite', () => {
  for (let i = 0; i < 40; i++) {
    const code = generateDeckCode();
    assert.equal(code.length, 8);
    assert.equal(isValidDeckCode(code), true);
    assert.doesNotMatch(code, /[01OI]/);
  }
  assert.equal(isValidDeckCode('abc'), false);
  assert.equal(isValidDeckCode('codigo com espaco'), false);
  assert.equal(isValidDeckCode('mau!codigo'), false);
});

test('hashEditToken é SHA-256 hex e hashesEqual usa comparação estável', () => {
  const token = generateEditToken();
  const hash = hashEditToken(token);
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.equal(hash.includes(token), false);
  assert.equal(hashesEqual(hash, hashEditToken(token)), true);
  assert.equal(hashesEqual(hash, hashEditToken(token + 'x')), false);
  assert.equal(hashesEqual(hash, 'curto'), false);
});

test('validateDeckPayload aceita um baralho válido e rejeita limites e chaves perigosas', () => {
  const clean = validateDeckPayload(validDeck({ name: '  Mesa  ' }));
  assert.equal(clean.name, 'Mesa');
  assert.equal(clean.questions.length, 1);

  assert.throws(() => validateDeckPayload(null), { code: 'INVALID_PAYLOAD' });
  assert.throws(() => validateDeckPayload(['x']), { code: 'INVALID_PAYLOAD' });
  assert.throws(() => validateDeckPayload(JSON.parse('{"__proto__":{"admin":true},"name":"A","questions":[]}')), {
    code: 'INVALID_PAYLOAD',
  });
  assert.throws(() => validateDeckPayload(validDeck({ name: '' })), { code: 'INVALID_DECK' });
  assert.throws(() => validateDeckPayload(validDeck({ name: 'n'.repeat(61) })), { code: 'INVALID_DECK' });
  assert.throws(() => validateDeckPayload(validDeck({ questions: [] })), { code: 'INVALID_DECK' });
  assert.throws(
    () =>
      validateDeckPayload(
        validDeck({
          questions: Array.from({ length: 51 }, (_, i) => validDeck().questions[0]),
        }),
      ),
    { code: 'INVALID_DECK' },
  );
  assert.throws(
    () =>
      validateDeckPayload(
        validDeck({
          questions: [{ ...validDeck().questions[0], difficulty: 'medio' }],
        }),
      ),
    { code: 'INVALID_DECK' },
  );
  assert.throws(
    () =>
      validateDeckPayload(
        validDeck({
          questions: [{ ...validDeck().questions[0], hints: ['só uma'] }],
        }),
      ),
    { code: 'INVALID_DECK' },
  );
});

test('readBearerToken lê só o cabeçalho Authorization e ignora o resto', () => {
  assert.equal(readBearerToken({ headers: { authorization: 'Bearer abc123' } }), 'abc123');
  assert.equal(readBearerToken({ headers: { authorization: 'Basic abc123' } }), null);
  assert.equal(readBearerToken({ headers: {} }), null);
});

test('openPersistentPool sem DATABASE_URL devolve null', async () => {
  assert.equal(await openPersistentPool({ databaseUrl: '' }), null);
});

test('sem pool, /api/decks responde 503 e /api/health continua igual', async () => {
  const srv = await startServer({ pool: null });
  try {
    const health = await (await fetch(srv.url + '/api/health')).json();
    assert.deepEqual(health, { ok: true, rooms: 0, questions: 346, bankSource: 'json' });

    for (const path of ['/api/decks', '/api/decks/abcd1234', '/api/decks/abcd1234/editor']) {
      const res = await fetch(srv.url + path, { method: path === '/api/decks' ? 'POST' : 'GET' });
      assert.equal(res.status, 503, path);
      const body = await res.json();
      assert.equal(body.ok, false);
      assert.equal(body.code, 'DB_UNAVAILABLE');
      assert.match(body.error, /base de dados/i);
    }
  } finally {
    await stopServer(srv);
  }
});

test('JSON malformado em /api/decks devolve 400 em português', async () => {
  // Pool falso: chega para o parser JSON correr; a validação falha antes de qualquer query.
  const srv = await startServer({ pool: {} });
  try {
    const res = await fetch(srv.url + '/api/decks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{ isto não é json',
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(body.code, 'INVALID_JSON');
    assert.match(body.error, /JSON válido/);
  } finally {
    await stopServer(srv);
  }
});

test('POST /api/decks rejeita payload inválido com 400', async () => {
  const srv = await startServer({ pool: {} });
  try {
    const res = await fetch(srv.url + '/api/decks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '', questions: [] }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(body.code, 'INVALID_DECK');
  } finally {
    await stopServer(srv);
  }
});

test('GET /api/decks/:code rejeita código com formato inválido', async () => {
  const srv = await startServer({ pool: {} });
  try {
    const res = await fetch(srv.url + '/api/decks/mau!');
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.code, 'INVALID_CODE');
  } finally {
    await stopServer(srv);
  }
});

test('rate limit de criação de baralhos devolve 429 depois do máximo', async () => {
  const srv = await startServer({
    pool: {},
    config: { deckCreateRateLimitMax: 2, deckCreateRateLimitWindowMs: 60_000 },
  });
  try {
    const payload = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validDeck()),
    };
    const first = await fetch(srv.url + '/api/decks', payload);
    const second = await fetch(srv.url + '/api/decks', payload);
    const third = await fetch(srv.url + '/api/decks', payload);
    // Com pool falso as duas primeiras falham na base (503), mas contam para o limite.
    assert.equal(first.status, 503);
    assert.equal(second.status, 503);
    assert.equal(third.status, 429);
    const body = await third.json();
    assert.equal(body.code, 'RATE_LIMITED');
    assert.ok(Number(third.headers.get('retry-after')) >= 1);
  } finally {
    await stopServer(srv);
  }
});
