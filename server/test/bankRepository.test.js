/**
 * Testes da leitura do banco oficial a partir do PostgreSQL e da escolha da origem do banco no arranque.
 * Os testes que precisam da base de dados são saltados quando DATABASE_URL não está definida.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../src/config.js';
import { loadBank, listThemes } from '../src/game/questions.js';
import { createPool } from '../src/db/pool.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedOfficialBank } from '../src/db/seed.js';
import { loadOfficialBankFromDb, resolveInitialBank } from '../src/db/bankRepository.js';
import { createApp } from '../src/app.js';

const config = loadConfig();
const skip = config.databaseUrl ? false : 'DATABASE_URL não definida: testes de PostgreSQL saltados.';
const bankPath = fileURLToPath(new URL('../data/perguntas.json', import.meta.url));

/** Palavra-passe fictícia usada nos testes de falha, para confirmar que nunca aparece nos avisos. */
const FAKE_PASSWORD = 'palavraPasseFicticia987';

let pool;
before(async () => {
  if (skip) return;
  pool = createPool(config);
  // Garante o esquema e o banco oficial, mesmo que os comandos db:* não tenham corrido antes.
  await runMigrations(pool);
  await seedOfficialBank(pool, loadBank(bankPath));
});
after(async () => {
  if (pool) await pool.end();
});

/** Ordena uma cópia do banco por id, para a comparação não depender da ordem. */
function byId(bank) {
  return [...bank].sort((a, b) => a.id - b.id);
}

/** Captura os avisos escritos com console.warn durante uma função assíncrona. */
async function captureWarnings(fn) {
  const original = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args.map(String).join(' '));
  try {
    return { result: await fn(), warnings };
  } finally {
    console.warn = original;
  }
}

test('loadOfficialBankFromDb devolve exatamente as mesmas perguntas, temas, dificuldades e pistas do JSON', { skip }, async () => {
  const fromJson = loadBank(bankPath);
  const fromDb = await loadOfficialBankFromDb(pool);
  assert.equal(fromDb.length, 346);
  assert.deepEqual(byId(fromDb), byId(fromJson));
  // Mesmos campos e mesma ordem de campos em cada pergunta.
  for (const q of fromDb) {
    assert.deepEqual(Object.keys(q), ['id', 'pergunta', 'resposta', 'tema', 'dificuldade', 'pista1', 'pista2', 'pista3']);
  }
  // Mesmos 13 temas com as mesmas contagens.
  assert.deepEqual(listThemes(fromDb), listThemes(fromJson));
  assert.equal(listThemes(fromDb).length - 1, 13);
});

test('loadOfficialBankFromDb ignora perguntas personalizadas (com dono)', { skip }, async () => {
  const owner = (await pool.query('INSERT INTO deck_owners (token_hash) VALUES ($1) RETURNING id', ['hash-teste-bank-repo'])).rows[0].id;
  try {
    await pool.query(
      `INSERT INTO questions (owner_id, prompt, answer, difficulty) VALUES ($1, $2, $3, $4)`,
      [owner, 'Pergunta personalizada de teste?', 'Resposta', 'facil'],
    );
    const fromDb = await loadOfficialBankFromDb(pool);
    assert.equal(fromDb.length, 346);
    assert.ok(fromDb.every((q) => q.pergunta !== 'Pergunta personalizada de teste?'));
  } finally {
    // Apagar o dono apaga também as perguntas dele, em cascata.
    await pool.query('DELETE FROM deck_owners WHERE id = $1', [owner]);
  }
});

test("resolveInitialBank sem DATABASE_URL usa o JSON (source 'json')", async () => {
  const { bank, source } = await resolveInitialBank({ databaseUrl: '', jsonPath: bankPath });
  assert.equal(source, 'json');
  assert.equal(bank.length, 346);
  assert.deepEqual(bank, loadBank(bankPath));
});

test("resolveInitialBank com DATABASE_URL válida e base populada usa o PostgreSQL (source 'postgres')", { skip }, async () => {
  const { bank, source } = await resolveInitialBank({
    databaseUrl: config.databaseUrl,
    databaseSsl: config.databaseSsl,
    jsonPath: bankPath,
  });
  assert.equal(source, 'postgres');
  assert.equal(bank.length, 346);
  assert.deepEqual(byId(bank), byId(loadBank(bankPath)));
});

test("resolveInitialBank com base de dados inacessível cai no JSON (source 'json-fallback') sem mostrar a palavra-passe", async () => {
  // Porta 1 fechada e palavra-passe fictícia: a ligação é recusada.
  const badUrl = 'postgresql://utilizador:' + FAKE_PASSWORD + '@127.0.0.1:1/hunch_inexistente';
  const { result, warnings } = await captureWarnings(() => resolveInitialBank({ databaseUrl: badUrl, jsonPath: bankPath }));
  assert.equal(result.source, 'json-fallback');
  assert.equal(result.bank.length, 346);
  assert.equal(warnings.length, 1);
  const logged = warnings.join('\n');
  assert.ok(!logged.includes(FAKE_PASSWORD), 'a palavra-passe não pode aparecer no aviso');
  assert.ok(!logged.includes(badUrl), 'o DATABASE_URL não pode aparecer no aviso');
});

test("resolveInitialBank com base sem as tabelas do esquema cai no JSON (source 'json-fallback')", { skip }, async () => {
  // Cria uma base vazia, sem migrações, a partir da mesma ligação de teste.
  const admin = createPool(config);
  const emptyName = 'hunch_sem_esquema_teste';
  try {
    await admin.query('DROP DATABASE IF EXISTS ' + emptyName);
    await admin.query('CREATE DATABASE ' + emptyName);
  } finally {
    await admin.end();
  }
  const url = new URL(config.databaseUrl);
  url.pathname = '/' + emptyName;
  try {
    const { result, warnings } = await captureWarnings(() =>
      resolveInitialBank({ databaseUrl: url.toString(), databaseSsl: config.databaseSsl, jsonPath: bankPath }),
    );
    assert.equal(result.source, 'json-fallback');
    assert.equal(result.bank.length, 346);
    assert.match(warnings.join('\n'), /questions/);
  } finally {
    const cleanup = createPool(config);
    await cleanup.query('DROP DATABASE IF EXISTS ' + emptyName);
    await cleanup.end();
  }
});

test("resolveInitialBank com esquema aplicado mas sem perguntas cai no JSON (source 'json-fallback')", { skip }, async () => {
  // Usa uma base própria, com o esquema aplicado mas sem importar perguntas, para não mexer na base partilhada
  // com os outros ficheiros de teste, que correm em paralelo.
  const emptyName = 'hunch_sem_perguntas_teste';
  const admin = createPool(config);
  try {
    await admin.query('DROP DATABASE IF EXISTS ' + emptyName);
    await admin.query('CREATE DATABASE ' + emptyName);
  } finally {
    await admin.end();
  }
  const url = new URL(config.databaseUrl);
  url.pathname = '/' + emptyName;
  const emptyPool = createPool({ databaseUrl: url.toString(), databaseSsl: config.databaseSsl });
  try {
    await runMigrations(emptyPool);
    await assert.rejects(loadOfficialBankFromDb(emptyPool), /vazio/);
    const { result, warnings } = await captureWarnings(() =>
      resolveInitialBank({ databaseUrl: url.toString(), databaseSsl: config.databaseSsl, jsonPath: bankPath }),
    );
    assert.equal(result.source, 'json-fallback');
    assert.equal(result.bank.length, 346);
    assert.match(warnings.join('\n'), /vazio/);
  } finally {
    await emptyPool.end();
    const cleanup = createPool(config);
    await cleanup.query('DROP DATABASE IF EXISTS ' + emptyName);
    await cleanup.end();
  }
});

test('/api/health indica a origem do banco sem expor dados da ligação', async () => {
  // createApp continua síncrona; por omissão a origem é o JSON.
  const instance = createApp({ config: { ...loadConfig(), port: 0 } });
  await new Promise((resolve) => instance.httpServer.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = instance.httpServer.address();
    const body = await (await fetch('http://127.0.0.1:' + port + '/api/health')).json();
    assert.deepEqual(body, { ok: true, rooms: 0, questions: 346, bankSource: 'json' });
  } finally {
    instance.close();
    await new Promise((resolve) => instance.httpServer.close(resolve));
  }

  // Quando o arranque passa um banco e a origem, /api/health mostra essa origem.
  const fromJson = loadBank(bankPath);
  const pg = createApp({ config: { ...loadConfig(), port: 0 }, bank: fromJson, bankSource: 'postgres' });
  await new Promise((resolve) => pg.httpServer.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = pg.httpServer.address();
    const body = await (await fetch('http://127.0.0.1:' + port + '/api/health')).json();
    assert.equal(body.bankSource, 'postgres');
    assert.equal(body.questions, 346);
  } finally {
    pg.close();
    await new Promise((resolve) => pg.httpServer.close(resolve));
  }
});
