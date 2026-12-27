/**
 * Testes da camada PostgreSQL: migrações, importação do banco oficial e restrições do esquema.
 * Sem DATABASE_URL definida, todos os testes são saltados, para `npm test` passar sem PostgreSQL.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../src/config.js';
import { loadBank } from '../src/game/questions.js';
import { createPool, safeDbErrorMessage } from '../src/db/pool.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedOfficialBank, themeSlug } from '../src/db/seed.js';

const config = loadConfig();
const skip = config.databaseUrl ? false : 'DATABASE_URL não definida: testes de PostgreSQL saltados.';
const bankPath = fileURLToPath(new URL('../data/perguntas.json', import.meta.url));

let pool;
before(() => {
  if (!skip) pool = createPool(config);
});
after(async () => {
  if (pool) await pool.end();
});

/** Conta linhas de uma tabela (nome fixo no próprio teste, nunca vindo de fora). */
async function count(table) {
  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM ' + table);
  return rows[0].n;
}

/** Confirma que uma query falha com o código de erro do PostgreSQL indicado. */
async function assertRejected(sql, params, code) {
  await assert.rejects(pool.query(sql, params), (err) => {
    assert.equal(err.code, code, 'código inesperado: ' + err.code + ' (' + err.message + ')');
    return true;
  });
}

test('themeSlug tira acentos, põe minúsculas e usa hífens', { skip }, () => {
  assert.equal(themeSlug('ciência'), 'ciencia');
  assert.equal(themeSlug('Portugal'), 'portugal');
  assert.equal(themeSlug('História '), 'historia');
});

test('safeDbErrorMessage nunca mostra o DATABASE_URL nem a palavra-passe', { skip }, () => {
  const url = 'postgresql://utilizador:segredo123@localhost:5432/hunch';
  const msg = safeDbErrorMessage(new Error('falhou a ligar a ' + url + ' com segredo123'), url);
  assert.ok(!msg.includes('segredo123'));
  assert.ok(!msg.includes(url));
});

test('runMigrations aplica o esquema inicial e é idempotente ao correr duas vezes', { skip }, async () => {
  await runMigrations(pool);
  const second = await runMigrations(pool);
  assert.deepEqual(second.applied, [], 'a segunda execução não deve aplicar nada');
  assert.ok(second.skipped.includes('001_initial_schema.sql'));
  const { rows } = await pool.query('SELECT version FROM schema_migrations WHERE version = $1', ['001_initial_schema.sql']);
  assert.equal(rows.length, 1);
  // Todas as tabelas do esquema aprovado existem.
  for (const table of ['themes', 'deck_owners', 'questions', 'question_hints', 'decks', 'deck_questions']) {
    const r = await pool.query('SELECT to_regclass($1) AS t', ['public.' + table]);
    assert.equal(r.rows[0].t, table, 'falta a tabela ' + table);
  }
});

test('seedOfficialBank importa 13 temas, 346 perguntas e 1038 pistas, e é idempotente', { skip }, async () => {
  await runMigrations(pool);
  const bank = loadBank(bankPath);
  const first = await seedOfficialBank(pool, bank);
  assert.deepEqual(first, { themes: 13, questions: 346, hints: 1038 });
  const second = await seedOfficialBank(pool, bank);
  assert.deepEqual(second, first);

  const themes = await pool.query("SELECT COUNT(*)::int AS n FROM themes WHERE kind = 'official'");
  assert.equal(themes.rows[0].n, 13);
  const questions = await pool.query('SELECT COUNT(*)::int AS n FROM questions WHERE legacy_id IS NOT NULL');
  assert.equal(questions.rows[0].n, 346);
  const hints = await pool.query(
    'SELECT COUNT(*)::int AS n FROM question_hints h JOIN questions q ON q.id = h.question_id WHERE q.legacy_id IS NOT NULL',
  );
  assert.equal(hints.rows[0].n, 1038);
  // Cada pergunta oficial tem exatamente as três pistas, e nenhuma pergunta oficial tem dono.
  const bad = await pool.query(
    `SELECT q.id FROM questions q LEFT JOIN question_hints h ON h.question_id = q.id
     WHERE q.legacy_id IS NOT NULL GROUP BY q.id HAVING COUNT(h.position) <> 3`,
  );
  assert.equal(bad.rows.length, 0);
  assert.equal((await pool.query('SELECT COUNT(*)::int AS n FROM questions WHERE legacy_id IS NOT NULL AND owner_id IS NOT NULL')).rows[0].n, 0);
  // O conteúdo importado coincide com o JSON (exemplo: pergunta 1).
  const q1 = await pool.query('SELECT prompt, answer, difficulty FROM questions WHERE legacy_id = $1', [1]);
  assert.deepEqual(q1.rows[0], { prompt: bank[0].pergunta, answer: bank[0].resposta, difficulty: bank[0].dificuldade });
});

test('as restrições SQL rejeitam dados inválidos', { skip }, async () => {
  await runMigrations(pool);
  await seedOfficialBank(pool, loadBank(bankPath));
  const theme = (await pool.query('SELECT id FROM themes ORDER BY id LIMIT 1')).rows[0].id;
  const question = (await pool.query('SELECT id FROM questions WHERE legacy_id = $1', [1])).rows[0].id;
  const before = { questions: await count('questions'), hints: await count('question_hints'), decks: await count('decks') };

  // Dificuldade fora da lista permitida.
  await assertRejected(
    'INSERT INTO questions (theme_id, prompt, answer, difficulty) VALUES ($1, $2, $3, $4)',
    [theme, 'Pergunta de teste?', 'Resposta', 'medio'],
    '23514',
  );
  // Pistas só nas posições 1, 2 e 3.
  for (const position of [0, 4]) {
    await assertRejected(
      'INSERT INTO question_hints (question_id, position, text) VALUES ($1, $2, $3)',
      [question, position, 'Pista de teste'],
      '23514',
    );
  }
  // Pergunta oficial (sem dono) sem tema.
  await assertRejected(
    'INSERT INTO questions (theme_id, owner_id, prompt, answer, difficulty) VALUES (NULL, NULL, $1, $2, $3)',
    ['Pergunta sem tema?', 'Resposta', 'facil'],
    '23514',
  );

  // Código de baralho inválido: curto demais, com espaço ou com símbolo não permitido.
  const owner = (await pool.query('INSERT INTO deck_owners (token_hash) VALUES ($1) RETURNING id', ['hash-de-teste-db'])).rows[0].id;
  try {
    for (const code of ['abc', 'codigo com espaco', 'mau!codigo', 'a'.repeat(17)]) {
      await assertRejected('INSERT INTO decks (code, name, owner_id) VALUES ($1, $2, $3)', [code, 'Baralho', owner], '23514');
    }
    // Um código válido é aceite.
    await pool.query('INSERT INTO decks (code, name, owner_id) VALUES ($1, $2, $3)', ['codigo-ok1', 'Baralho', owner]);
  } finally {
    // Limpa o dono de teste; os baralhos dele são apagados em cascata.
    await pool.query('DELETE FROM deck_owners WHERE id = $1', [owner]);
  }

  assert.deepEqual(
    { questions: await count('questions'), hints: await count('question_hints'), decks: await count('decks') },
    before,
    'os dados rejeitados não podem ficar guardados',
  );
});
