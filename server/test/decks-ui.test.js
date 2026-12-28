/**
 * Testes do ecrã /baralhos: a rota SPA e a lógica do cliente (validação, erros,
 * lista local, Bearer sem token na URL e cópia com fallback).
 * A lógica vive em client/src/decksApi.js e é testada aqui como o motion.js.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import {
  DECK_ERROR_MESSAGES,
  DECKS_STORAGE_KEY,
  bearerHeaders,
  copyText,
  deckPath,
  editorPath,
  emptyDeckDraft,
  forgetLocalDeck,
  isValidDeckCode,
  messageForDeckError,
  readLocalDecks,
  rememberLocalDeck,
  validateDeckDraft,
  writeLocalDecks,
} from '../../client/src/decksApi.js';

const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));
const indexPath = fileURLToPath(new URL('../../client/dist/index.html', import.meta.url));

/** Armazenamento em memória, com a mesma API mínima do localStorage. */
function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = String(value);
    },
  };
}

/** Arranca a app numa porta livre. */
async function startServer() {
  const instance = createApp({ config: loadConfig({}) });
  await new Promise((resolve) => instance.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = instance.httpServer.address();
  return { ...instance, url: 'http://127.0.0.1:' + port };
}

async function stopServer(srv) {
  await Promise.resolve(srv.close());
  await new Promise((resolve) => srv.httpServer.close(resolve));
}

test('validateDeckDraft aceita um baralho válido e rejeita os limites', () => {
  const draft = emptyDeckDraft();
  draft.name = '  Mesa  ';
  draft.questions[0] = {
    prompt: 'Qual é a capital de Portugal?',
    answer: 'Lisboa',
    difficulty: 'facil',
    hints: ['Fica na Europa.', 'Fica junto ao Tejo.', 'Começa por L e tem 6 letras.'],
  };
  const ok = validateDeckDraft(draft);
  assert.equal(ok.ok, true);
  assert.equal(ok.payload.name, 'Mesa');
  assert.equal(ok.payload.questions.length, 1);

  assert.equal(validateDeckDraft({ name: '', questions: draft.questions }).ok, false);
  assert.equal(validateDeckDraft({ name: 'n'.repeat(61), questions: draft.questions }).ok, false);
  assert.equal(validateDeckDraft({ name: 'Mesa', questions: [] }).ok, false);
  assert.equal(
    validateDeckDraft({
      name: 'Mesa',
      questions: Array.from({ length: 51 }, () => draft.questions[0]),
    }).ok,
    false,
  );
  assert.equal(
    validateDeckDraft({
      name: 'Mesa',
      questions: [{ ...draft.questions[0], prompt: '' }],
    }).ok,
    false,
  );
  assert.equal(
    validateDeckDraft({
      name: 'Mesa',
      questions: [{ ...draft.questions[0], answer: 'a'.repeat(121) }],
    }).ok,
    false,
  );
  assert.equal(
    validateDeckDraft({
      name: 'Mesa',
      questions: [{ ...draft.questions[0], difficulty: 'medio' }],
    }).ok,
    false,
  );
  assert.equal(
    validateDeckDraft({
      name: 'Mesa',
      questions: [{ ...draft.questions[0], hints: ['só uma'] }],
    }).ok,
    false,
  );
  assert.equal(
    validateDeckDraft({
      name: 'Mesa',
      questions: [{ ...draft.questions[0], hints: ['ok', '', 'ainda'] }],
    }).ok,
    false,
  );
});

test('messageForDeckError traduz 400, 413, 429 e 503 para pt-PT', () => {
  assert.equal(messageForDeckError(503, { error: 'ignored' }), DECK_ERROR_MESSAGES[503]);
  assert.match(messageForDeckError(503, {}), /base de dados não está ligada/);
  assert.equal(messageForDeckError(413, {}), DECK_ERROR_MESSAGES[413]);
  assert.equal(messageForDeckError(429, {}), DECK_ERROR_MESSAGES[429]);
  assert.equal(messageForDeckError(400, { error: 'O nome do baralho tem de ter entre 1 e 60 caracteres.' }), 'O nome do baralho tem de ter entre 1 e 60 caracteres.');
  assert.equal(messageForDeckError(400, {}), DECK_ERROR_MESSAGES[400]);
  assert.equal(messageForDeckError(403, { error: 'O token de edição não é válido.' }), 'O token de edição não é válido.');
});

test('editorPath e deckPath nunca incluem o token; Bearer vai só no cabeçalho', () => {
  const token = 'segredo-de-edicao';
  assert.equal(editorPath('Abcd2345'), '/api/decks/Abcd2345/editor');
  assert.equal(deckPath('Abcd2345'), '/api/decks/Abcd2345');
  assert.equal(editorPath('Abcd2345').includes(token), false);
  assert.equal(deckPath('Abcd2345').includes('?'), false);
  assert.deepEqual(bearerHeaders(token), { Authorization: 'Bearer ' + token });
  assert.equal(isValidDeckCode('Abcd2345'), true);
  assert.equal(isValidDeckCode('mau!'), false);
});

test('lista local: grava, abre, esquece e sobrevive a JSON inválido ou storage a falhar', () => {
  const storage = memoryStorage();
  assert.deepEqual(readLocalDecks(storage), []);

  rememberLocalDeck(storage, { code: 'Abcd2345', name: 'Mesa', editToken: 'tok-1', questionCount: 2 });
  rememberLocalDeck(storage, { code: 'Wxyz6789', name: 'Sala', editToken: 'tok-2', questionCount: 1 });
  const listed = readLocalDecks(storage);
  assert.equal(listed.length, 2);
  assert.equal(listed[0].code, 'Wxyz6789');
  assert.equal(listed[1].editToken, 'tok-1');

  const afterForget = forgetLocalDeck(storage, 'Wxyz6789');
  assert.equal(afterForget.length, 1);
  assert.equal(afterForget[0].code, 'Abcd2345');

  storage.setItem(DECKS_STORAGE_KEY, '{ isto não é json');
  assert.deepEqual(readLocalDecks(storage), []);

  const broken = {
    getItem() {
      throw new Error('bloqueado');
    },
    setItem() {
      throw new Error('quota');
    },
  };
  assert.deepEqual(readLocalDecks(broken), []);
  assert.equal(writeLocalDecks(broken, []), false);
});

test('copyText usa a Clipboard API e cai no fallback se ela falhar ou não existir', async () => {
  const written = [];
  const clipboardOk = {
    async writeText(text) {
      written.push(text);
    },
  };
  assert.equal(await copyText('ABC', { clipboard: clipboardOk }), true);
  assert.deepEqual(written, ['ABC']);

  const clipboardFail = {
    async writeText() {
      throw new Error('denied');
    },
  };
  let fallbackValue = '';
  assert.equal(
    await copyText('TOKEN', {
      clipboard: clipboardFail,
      fallback(text) {
        fallbackValue = text;
        return true;
      },
    }),
    true,
  );
  assert.equal(fallbackValue, 'TOKEN');

  assert.equal(await copyText('X', { clipboard: null, fallback: () => false }), false);
  assert.equal(await copyText('X', {}), false);
});

test('GET /baralhos devolve a app Vue, como /regras, quando client/dist existe', async () => {
  // Os testes correm antes do build no CI: se ainda não houver dist, cria um index mínimo só para esta prova.
  const createdStub = !existsSync(indexPath);
  if (createdStub) {
    mkdirSync(clientDist, { recursive: true });
    writeFileSync(indexPath, '<!doctype html><html lang="pt-PT"><title>Hunch</title><body>app</body></html>');
  }
  const srv = await startServer();
  try {
    const decks = await fetch(srv.url + '/baralhos');
    const rules = await fetch(srv.url + '/regras');
    assert.equal(decks.status, 200);
    assert.equal(rules.status, 200);
    assert.match(decks.headers.get('content-type') || '', /html/);
    const html = await decks.text();
    assert.match(html, /Hunch|app|html/i);
    // Recarregar /baralhos não pode expor código-fonte.
    const source = await fetch(srv.url + '/client/src/components/DecksView.vue');
    assert.equal(source.status, 404);
  } finally {
    await stopServer(srv);
    if (createdStub) {
      rmSync(clientDist, { recursive: true, force: true });
    }
  }
});

test('o servidor declara /baralhos na lista de páginas SPA', () => {
  const src = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(src, /'\/baralhos'/);
  const router = readFileSync(new URL('../../client/src/router.js', import.meta.url), 'utf8');
  assert.match(router, /\/baralhos/);
  const home = readFileSync(new URL('../../client/src/components/HomeView.vue', import.meta.url), 'utf8');
  assert.match(home, /href="\/baralhos"/);
});
