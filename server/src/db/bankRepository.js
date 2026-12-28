/**
 * Leitura do banco oficial de perguntas a partir do PostgreSQL e escolha da origem do banco no arranque.
 * O banco devolvido tem exatamente o mesmo formato do perguntas.json, para o jogo não notar a diferença.
 */
import { fileURLToPath } from 'node:url';
import { loadBank, validateBank, validateHintStyle } from '../game/questions.js';
import { DatabaseError, createPool, safeDbErrorMessage } from './pool.js';

const defaultBankPath = fileURLToPath(new URL('../../data/perguntas.json', import.meta.url));

/**
 * Lê as perguntas oficiais (sem dono) com o tema e as pistas, por ordem determinística.
 * Todos os valores são fixos na própria query; não há dados vindos do cliente.
 */
const OFFICIAL_BANK_SQL = `
  SELECT
    q.id,
    q.legacy_id,
    q.prompt,
    q.answer,
    q.difficulty,
    t.name AS theme_name,
    h.position,
    h.text AS hint_text
  FROM questions q
  LEFT JOIN themes t ON t.id = q.theme_id
  LEFT JOIN question_hints h ON h.question_id = q.id
  WHERE q.owner_id IS NULL
  ORDER BY COALESCE(q.legacy_id, q.id) ASC, h.position ASC
`;

/**
 * Carrega o banco oficial da base de dados e reconstrói o formato do jogo:
 * { id, pergunta, resposta, tema, dificuldade, pista1, pista2, pista3 }.
 * O id é o legacy_id (id original do JSON) ou, se não existir, o id da base de dados.
 * Valida o resultado com as mesmas regras do JSON. Lança erro se não houver perguntas.
 */
export async function loadOfficialBankFromDb(pool) {
  const { rows } = await pool.query(OFFICIAL_BANK_SQL);
  if (rows.length === 0) {
    throw new DatabaseError('O banco oficial na base de dados está vazio.');
  }

  // Agrupa as linhas (uma por pista) por pergunta, mantendo a ordem da query.
  const byQuestion = new Map();
  for (const row of rows) {
    let question = byQuestion.get(row.id);
    if (!question) {
      question = {
        id: row.legacy_id ?? Number(row.id),
        pergunta: row.prompt,
        resposta: row.answer,
        tema: row.theme_name,
        dificuldade: row.difficulty,
      };
      byQuestion.set(row.id, question);
    }
    // Cada pista vai para o campo pista1, pista2 ou pista3 conforme a posição.
    if (row.position !== null && row.position >= 1 && row.position <= 3) {
      question['pista' + row.position] = row.hint_text;
    }
  }

  const bank = [...byQuestion.values()];
  // Mesmas regras de qualidade do arranque com JSON: estrutura, dificuldade e estilo das pistas.
  return validateHintStyle(validateBank(bank));
}

/**
 * Escolhe o banco inicial do servidor:
 * - sem DATABASE_URL: lê o JSON e devolve source 'json';
 * - com DATABASE_URL: tenta o PostgreSQL e devolve source 'postgres';
 * - se o PostgreSQL falhar (ligação, tabelas em falta, banco vazio ou inválido): usa o JSON com source 'json-fallback'.
 * O Pool é sempre fechado depois da leitura, para não deixar ligações abertas.
 */
export async function resolveInitialBank({ databaseUrl = '', databaseSsl = false, jsonPath = defaultBankPath } = {}) {
  if (typeof databaseUrl !== 'string' || databaseUrl.trim() === '') {
    return { bank: loadBank(jsonPath), source: 'json' };
  }

  let pool;
  try {
    pool = createPool({ databaseUrl, databaseSsl });
    const bank = await loadOfficialBankFromDb(pool);
    return { bank, source: 'postgres' };
  } catch (err) {
    // Aviso seguro: a mensagem é limpa de URL e credenciais antes de ir para o log.
    console.warn(
      '[db] não foi possível carregar o banco do PostgreSQL; a usar o ficheiro JSON. Motivo: ' +
        safeDbErrorMessage(err, databaseUrl),
    );
  } finally {
    if (pool) {
      try {
        await pool.end();
      } catch {
        // Fechar o Pool não deve impedir o arranque com o JSON.
      }
    }
  }
  return { bank: loadBank(jsonPath), source: 'json-fallback' };
}

/**
 * Abre um Pool persistente para as rotas de baralhos. Sem DATABASE_URL devolve null.
 * Se a ligação falhar, regista um aviso seguro e devolve null: o jogo continua com o JSON
 * e /api/decks responde 503, sem impedir o arranque.
 */
export async function openPersistentPool({ databaseUrl = '', databaseSsl = false } = {}) {
  if (typeof databaseUrl !== 'string' || databaseUrl.trim() === '') return null;

  let pool;
  try {
    pool = createPool({ databaseUrl, databaseSsl });
    // Confirma que a base aceita pedidos antes de a entregar à aplicação.
    await pool.query('SELECT 1');
    return pool;
  } catch (err) {
    console.warn(
      '[db] não foi possível abrir o pool persistente dos baralhos. Motivo: ' +
        safeDbErrorMessage(err, databaseUrl),
    );
    if (pool) {
      try {
        await pool.end();
      } catch {
        // Fechar um Pool que nem chegou a servir não deve impedir o arranque.
      }
    }
    return null;
  }
}
