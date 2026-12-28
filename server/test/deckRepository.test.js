/**
 * Testes de integração dos baralhos personalizados no PostgreSQL.
 * Sem DATABASE_URL todos são saltados, para `npm test` passar sem base de dados.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { loadBank } from '../src/game/questions.js';
import { createPool } from '../src/db/pool.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedOfficialBank } from '../src/db/seed.js';
import { loadOfficialBankFromDb } from '../src/db/bankRepository.js';
import {
  createDeck,
  deleteDeck,
  getDeckForEditor,
  getDeckSummaryByCode,
  hashEditToken,
  updateDeck,
} from '../src/db/deckRepository.js';

const config = loadConfig();
const skip = config.databaseUrl ? false : 'DATABASE_URL não definida: testes de PostgreSQL saltados.';
const bankPath = fileURLToPath(new URL('../data/perguntas.json', import.meta.url));
// Base própria: os outros ficheiros de teste correm em paralelo e contam linhas da base partilhada.
const DECK_DB = 'hunch_decks_teste';

let pool;
let deckDatabaseUrl;
before(async () => {
  if (skip) return;
  const admin = createPool(config);
  try {
    await admin.query('DROP DATABASE IF EXISTS ' + DECK_DB);
    await admin.query('CREATE DATABASE ' + DECK_DB);
  } finally {
    await admin.end();
  }
  const url = new URL(config.databaseUrl);
  url.pathname = '/' + DECK_DB;
  deckDatabaseUrl = url.toString();
  pool = createPool({ databaseUrl: deckDatabaseUrl, databaseSsl: config.databaseSsl });
  await runMigrations(pool);
  await seedOfficialBank(pool, loadBank(bankPath));
});
after(async () => {
  if (pool) await pool.end();
  if (skip) return;
  const admin = createPool(config);
  try {
    await admin.query('DROP DATABASE IF EXISTS ' + DECK_DB);
  } finally {
    await admin.end();
  }
});

/** Duas perguntas de dificuldades diferentes, para o resumo e o editor. */
function sampleQuestions() {
  return [
    {
      prompt: 'Qual é a capital de Portugal?',
      answer: 'Lisboa',
      difficulty: 'facil',
      hints: ['Fica na Europa.', 'Fica junto ao Tejo.', 'Começa por L e tem 6 letras.'],
    },
    {
      prompt: 'Quantos ossos tem um adulto?',
      answer: '206',
      difficulty: 'intermedia',
      hints: ['Tem 3 algarismos.', 'Está entre 200 e 250.', 'Termina em 6.'],
    },
  ];
}

async function startServer() {
  // Pool próprio da app: o close() da aplicação fecha-o, sem mexer no pool partilhado dos testes.
  const appPool = createPool({ databaseUrl: deckDatabaseUrl, databaseSsl: config.databaseSsl });
  const instance = createApp({ config: { ...config, port: 0, databaseUrl: deckDatabaseUrl }, pool: appPool });
  await new Promise((resolve) => instance.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = instance.httpServer.address();
  return { ...instance, url: 'http://127.0.0.1:' + port };
}

async function stopServer(srv) {
  await Promise.resolve(srv.close());
  await new Promise((resolve) => srv.httpServer.close(resolve));
}

/** Captura consola durante uma função, para garantir que o token não aparece nos logs. */
async function captureLogs(fn) {
  const lines = [];
  const original = { log: console.log, warn: console.warn, error: console.error };
  console.log = (...args) => lines.push(args.map(String).join(' '));
  console.warn = (...args) => lines.push(args.map(String).join(' '));
  console.error = (...args) => lines.push(args.map(String).join(' '));
  try {
    return { result: await fn(), lines };
  } finally {
    console.log = original.log;
    console.warn = original.warn;
    console.error = original.error;
  }
}

test('createDeck grava só o hash SHA-256 e devolve o editToken apenas na criação', { skip }, async () => {
  const created = await createDeck(pool, { name: 'Convívio', questions: sampleQuestions() });
  try {
    assert.match(created.code, /^[A-Za-z0-9_-]{8}$/);
    assert.doesNotMatch(created.code, /[01OI]/);
    assert.equal(created.name, 'Convívio');
    assert.equal(created.questionCount, 2);
    assert.deepEqual(created.difficulties, ['facil', 'intermedia']);
    assert.equal(typeof created.editToken, 'string');
    assert.ok(created.editToken.length >= 32);

    const owners = await pool.query('SELECT token_hash FROM deck_owners WHERE token_hash = $1', [
      hashEditToken(created.editToken),
    ]);
    assert.equal(owners.rows.length, 1);
    assert.equal(owners.rows[0].token_hash, createHash('sha256').update(created.editToken, 'utf8').digest('hex'));
    const leaked = await pool.query('SELECT token_hash FROM deck_owners WHERE token_hash = $1', [created.editToken]);
    assert.equal(leaked.rows.length, 0, 'o token em claro não pode ficar na base');
  } finally {
    await pool.query('DELETE FROM deck_owners WHERE token_hash = $1', [hashEditToken(created.editToken)]);
  }
});

test('getDeckSummaryByCode não devolve perguntas, respostas nem pistas', { skip }, async () => {
  const created = await createDeck(pool, { name: 'Resumo', questions: sampleQuestions() });
  try {
    const summary = await getDeckSummaryByCode(pool, created.code);
    assert.deepEqual(Object.keys(summary).sort(), ['code', 'difficulties', 'name', 'questionCount']);
    assert.equal(summary.questionCount, 2);
    const dumped = JSON.stringify(summary);
    assert.equal(dumped.includes('Lisboa'), false);
    assert.equal(dumped.includes('Qual é a capital'), false);
    assert.equal(dumped.includes('Começa por L'), false);
  } finally {
    await pool.query('DELETE FROM deck_owners WHERE token_hash = $1', [hashEditToken(created.editToken)]);
  }
});

test('getDeckForEditor exige token válido e não revela o baralho em 401/403', { skip }, async () => {
  const created = await createDeck(pool, { name: 'Editor', questions: sampleQuestions() });
  try {
    const deck = await getDeckForEditor(pool, created.code, created.editToken);
    assert.equal(deck.questions.length, 2);
    assert.equal(deck.questions[0].answer, 'Lisboa');
    assert.equal(deck.questions[0].hints.length, 3);

    await assert.rejects(() => getDeckForEditor(pool, created.code, ''), { status: 401, code: 'UNAUTHORIZED' });
    await assert.rejects(() => getDeckForEditor(pool, created.code, 'token-errado'), { status: 403, code: 'FORBIDDEN' });
    await assert.rejects(() => getDeckForEditor(pool, 'naoexiste1', created.editToken), {
      status: 404,
      code: 'DECK_NOT_FOUND',
    });
  } finally {
    await pool.query('DELETE FROM deck_owners WHERE token_hash = $1', [hashEditToken(created.editToken)]);
  }
});

test('updateDeck substitui as perguntas sem deixar órfãos', { skip }, async () => {
  const created = await createDeck(pool, { name: 'Antigo', questions: sampleQuestions() });
  try {
    const owner = (
      await pool.query('SELECT owner_id FROM decks WHERE code = $1', [created.code])
    ).rows[0].owner_id;
    const beforeIds = (
      await pool.query('SELECT id FROM questions WHERE owner_id = $1 ORDER BY id', [owner])
    ).rows.map((r) => r.id);
    assert.equal(beforeIds.length, 2);

    const updated = await updateDeck(pool, created.code, created.editToken, {
      name: 'Novo',
      questions: [
        {
          prompt: 'Nova pergunta?',
          answer: 'Nova',
          difficulty: 'dificil',
          hints: ['Pista A.', 'Pista B.', 'Pista C.'],
        },
      ],
    });
    assert.equal(updated.name, 'Novo');
    assert.equal(updated.questionCount, 1);
    assert.deepEqual(updated.difficulties, ['dificil']);

    const afterIds = (await pool.query('SELECT id FROM questions WHERE owner_id = $1', [owner])).rows.map((r) => r.id);
    assert.equal(afterIds.length, 1);
    for (const oldId of beforeIds) {
      assert.equal(afterIds.includes(oldId), false, 'a pergunta antiga não pode ficar órfã');
    }
    const orphans = await pool.query(
      `SELECT q.id FROM questions q
       WHERE q.owner_id = $1
         AND NOT EXISTS (SELECT 1 FROM deck_questions dq WHERE dq.question_id = q.id)`,
      [owner],
    );
    assert.equal(orphans.rows.length, 0);
    const editor = await getDeckForEditor(pool, created.code, created.editToken);
    assert.equal(editor.questions[0].prompt, 'Nova pergunta?');
  } finally {
    await pool.query('DELETE FROM deck_owners WHERE token_hash = $1', [hashEditToken(created.editToken)]);
  }
});

test('deleteDeck apaga o dono e o CASCADE remove baralho, perguntas e pistas', { skip }, async () => {
  const created = await createDeck(pool, { name: 'Apagar', questions: sampleQuestions() });
  const hash = hashEditToken(created.editToken);
  const owner = (await pool.query('SELECT id FROM deck_owners WHERE token_hash = $1', [hash])).rows[0].id;
  await deleteDeck(pool, created.code, created.editToken);

  assert.equal((await pool.query('SELECT id FROM deck_owners WHERE id = $1', [owner])).rows.length, 0);
  assert.equal((await pool.query('SELECT id FROM decks WHERE code = $1', [created.code])).rows.length, 0);
  assert.equal((await pool.query('SELECT id FROM questions WHERE owner_id = $1', [owner])).rows.length, 0);
});

test('as perguntas personalizadas não entram no banco oficial', { skip }, async () => {
  const created = await createDeck(pool, { name: 'Privado', questions: sampleQuestions() });
  try {
    const official = await loadOfficialBankFromDb(pool);
    assert.equal(official.length, 346);
    assert.ok(official.every((q) => q.pergunta !== 'Qual é a capital de Portugal?'));
    assert.ok(official.every((q) => q.pergunta !== 'Quantos ossos tem um adulto?'));
  } finally {
    await pool.query('DELETE FROM deck_owners WHERE token_hash = $1', [hashEditToken(created.editToken)]);
  }
});

test('rotas HTTP: criar, resumo, editor, editar e apagar, com Bearer e Cache-Control', { skip }, async () => {
  const srv = await startServer();
  try {
    const { result: createdRes, lines } = await captureLogs(() =>
      fetch(srv.url + '/api/decks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'HTTP', questions: sampleQuestions() }),
      }),
    );
    assert.equal(createdRes.status, 201);
    assert.equal(createdRes.headers.get('cache-control'), 'no-store');
    const created = await createdRes.json();
    assert.equal(created.ok, true);
    assert.equal(created.questionCount, 2);
    assert.equal(typeof created.editToken, 'string');
    assert.equal(lines.join('\n').includes(created.editToken), false, 'o token não pode aparecer nos logs');

    const summaryRes = await fetch(srv.url + '/api/decks/' + created.code);
    assert.equal(summaryRes.status, 200);
    const summary = await summaryRes.json();
    assert.equal(summary.questionCount, 2);
    assert.equal(JSON.stringify(summary).includes('Lisboa'), false);
    assert.equal(JSON.stringify(summary).includes(created.editToken), false);

    const noAuth = await fetch(srv.url + '/api/decks/' + created.code + '/editor');
    assert.equal(noAuth.status, 401);
    const noAuthBody = await noAuth.json();
    assert.equal(noAuthBody.code, 'UNAUTHORIZED');
    assert.equal(JSON.stringify(noAuthBody).includes('Lisboa'), false);

    const queryToken = await fetch(
      srv.url + '/api/decks/' + created.code + '/editor?token=' + encodeURIComponent(created.editToken),
    );
    assert.equal(queryToken.status, 401, 'o token na query string não pode autenticar');

    const badAuth = await fetch(srv.url + '/api/decks/' + created.code + '/editor', {
      headers: { Authorization: 'Bearer token-errado' },
    });
    assert.equal(badAuth.status, 403);
    const badBody = await badAuth.json();
    assert.equal(JSON.stringify(badBody).includes('Lisboa'), false);

    const editorRes = await fetch(srv.url + '/api/decks/' + created.code + '/editor', {
      headers: { Authorization: 'Bearer ' + created.editToken },
    });
    assert.equal(editorRes.status, 200);
    const editor = await editorRes.json();
    assert.equal(editor.questions.length, 2);
    assert.equal(editor.questions[0].hints.length, 3);

    const missing = await fetch(srv.url + '/api/decks/naoexiste1');
    assert.equal(missing.status, 404);

    const putRes = await fetch(srv.url + '/api/decks/' + created.code, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + created.editToken,
      },
      body: JSON.stringify({
        name: 'HTTP editado',
        questions: [
          {
            prompt: 'Pergunta editada?',
            answer: 'Editada',
            difficulty: 'dificil',
            hints: ['Um.', 'Dois.', 'Três.'],
          },
        ],
      }),
    });
    assert.equal(putRes.status, 200);
    const putBody = await putRes.json();
    assert.equal(putBody.name, 'HTTP editado');
    assert.equal(putBody.editToken, undefined);

    const delNoAuth = await fetch(srv.url + '/api/decks/' + created.code, { method: 'DELETE' });
    assert.equal(delNoAuth.status, 401);

    const delRes = await fetch(srv.url + '/api/decks/' + created.code, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer ' + created.editToken },
    });
    assert.equal(delRes.status, 200);
    const gone = await fetch(srv.url + '/api/decks/' + created.code);
    assert.equal(gone.status, 404);
  } finally {
    await stopServer(srv);
  }
});

test('PUT e DELETE respeitam o rate limit de escrita por IP', { skip }, async () => {
  const appPool = createPool({ databaseUrl: deckDatabaseUrl, databaseSsl: config.databaseSsl });
  const instance = createApp({
    config: {
      ...config,
      port: 0,
      databaseUrl: deckDatabaseUrl,
      deckWriteRateLimitMax: 2,
      deckWriteRateLimitWindowMs: 60_000,
    },
    pool: appPool,
  });
  await new Promise((resolve) => instance.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = instance.httpServer.address();
  const url = 'http://127.0.0.1:' + port;
  try {
    const created = await (
      await fetch(url + '/api/decks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Limite', questions: sampleQuestions() }),
      })
    ).json();
    const headers = {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + created.editToken,
    };
    const body = JSON.stringify({ name: 'Limite', questions: sampleQuestions() });
    const first = await fetch(url + '/api/decks/' + created.code, { method: 'PUT', headers, body });
    const second = await fetch(url + '/api/decks/' + created.code, { method: 'PUT', headers, body });
    const third = await fetch(url + '/api/decks/' + created.code, { method: 'PUT', headers, body });
    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.equal(third.status, 429);
  } finally {
    await Promise.resolve(instance.close());
    await new Promise((resolve) => instance.httpServer.close(resolve));
  }
});
