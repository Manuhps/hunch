/**
 * Persistência dos baralhos personalizados no PostgreSQL.
 * O código de edição nunca é guardado em claro: só o SHA-256 hex fica em deck_owners.token_hash.
 * Todas as queries são parametrizadas e as escritas correm dentro de uma transação.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/** Formato aceite para o código público do baralho (o mesmo CHECK da tabela decks). */
export const DECK_CODE_PATTERN = /^[A-Za-z0-9_-]{6,16}$/;

/** Alfabeto do código gerado: 8 caracteres, sem 0/O/1/I para reduzir confusões ao copiar. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz23456789';

/** Tentativas máximas quando o código gerado colide com um UNIQUE já existente. */
const CODE_RETRY_LIMIT = 8;

/** Erro de baralho com estado HTTP e código estável, mensagem já em pt-PT. */
export class DeckError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'DeckError';
    this.status = status;
    this.code = code;
  }
}

/** Verdadeiro se o código tem o formato aceite pela base e pelas rotas. */
export function isValidDeckCode(code) {
  return typeof code === 'string' && DECK_CODE_PATTERN.test(code);
}

/** SHA-256 hex do token de edição. O token em claro nunca entra na base nem nos logs. */
export function hashEditToken(token) {
  return createHash('sha256').update(String(token), 'utf8').digest('hex');
}

/**
 * Compara dois hashes SHA-256 hex em tempo constante.
 * Se os comprimentos diferirem, devolve falso sem chamar timingSafeEqual (que exige o mesmo tamanho).
 */
export function hashesEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const a = Buffer.from(left, 'utf8');
  const b = Buffer.from(right, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Gera um código de 8 caracteres no alfabeto sem 0/O/1/I, com bytes aleatórios. */
export function generateDeckCode() {
  const alphabetLength = CODE_ALPHABET.length;
  // Descarta bytes que enviesariam o módulo, para cada carácter ser uniforme.
  const limit = Math.floor(256 / alphabetLength) * alphabetLength;
  let code = '';
  while (code.length < 8) {
    const bytes = randomBytes(16);
    for (const byte of bytes) {
      if (byte >= limit) continue;
      code += CODE_ALPHABET[byte % alphabetLength];
      if (code.length === 8) break;
    }
  }
  return code;
}

/** Gera o token de edição: 32 bytes em base64url, mostrado só na criação. */
export function generateEditToken() {
  return randomBytes(32).toString('base64url');
}

/** Dificuldades distintas presentes nas perguntas, pela ordem facil, intermedia, dificil. */
function uniqueDifficulties(questions) {
  const order = ['facil', 'intermedia', 'dificil'];
  const present = new Set(questions.map((q) => q.difficulty));
  return order.filter((d) => present.has(d));
}

/** Corre fn dentro de uma transação; faz ROLLBACK se falhar e liberta sempre o cliente. */
async function withTransaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Se a ligação caiu, o ROLLBACK já não é possível; o erro original é o que importa.
    }
    throw err;
  } finally {
    client.release();
  }
}

/** Insere as perguntas do dono, as 3 pistas e a ligação ao baralho, pela ordem recebida. */
async function insertDeckQuestions(client, { deckId, ownerId, questions }) {
  for (let i = 0; i < questions.length; i++) {
    const question = questions[i];
    // Perguntas personalizadas têm dono e podem existir sem tema oficial.
    const inserted = await client.query(
      `INSERT INTO questions (theme_id, owner_id, prompt, answer, difficulty)
       VALUES (NULL, $1, $2, $3, $4)
       RETURNING id`,
      [ownerId, question.prompt, question.answer, question.difficulty],
    );
    const questionId = inserted.rows[0].id;
    for (let position = 1; position <= 3; position++) {
      await client.query(
        'INSERT INTO question_hints (question_id, position, text) VALUES ($1, $2, $3)',
        [questionId, position, question.hints[position - 1]],
      );
    }
    await client.query(
      'INSERT INTO deck_questions (deck_id, question_id, position) VALUES ($1, $2, $3)',
      [deckId, questionId, i + 1],
    );
  }
}

/**
 * Cria o dono, o baralho, as perguntas e as pistas numa única transação.
 * Devolve { code, name, questionCount, difficulties, editToken }. O editToken só sai daqui.
 */
export async function createDeck(pool, { name, questions }) {
  const editToken = generateEditToken();
  const tokenHash = hashEditToken(editToken);

  let lastError;
  for (let attempt = 0; attempt < CODE_RETRY_LIMIT; attempt++) {
    const code = generateDeckCode();
    try {
      await withTransaction(pool, async (client) => {
        const owner = await client.query(
          'INSERT INTO deck_owners (token_hash) VALUES ($1) RETURNING id',
          [tokenHash],
        );
        const ownerId = owner.rows[0].id;
        const deck = await client.query(
          'INSERT INTO decks (code, name, owner_id) VALUES ($1, $2, $3) RETURNING id',
          [code, name, ownerId],
        );
        await insertDeckQuestions(client, { deckId: deck.rows[0].id, ownerId, questions });
      });
      return {
        code,
        name,
        questionCount: questions.length,
        difficulties: uniqueDifficulties(questions),
        editToken,
      };
    } catch (err) {
      lastError = err;
      // 23505 = unique_violation. Só repetimos se o código público colidiu; o hash do token é único na prática.
      // Qualquer UNIQUE nesta transação (código ou, em teoria, o hash) justifica nova tentativa.
      if (err?.code === '23505') continue;
      throw err;
    }
  }
  throw lastError ?? new DeckError(500, 'INTERNAL', 'Não foi possível criar o baralho.');
}

/**
 * Resumo público de um baralho: código, nome, número de perguntas e dificuldades.
 * Não devolve perguntas, respostas nem pistas.
 */
export async function getDeckSummaryByCode(pool, code) {
  const { rows } = await pool.query(
    `SELECT
       d.code,
       d.name,
       COUNT(dq.question_id)::int AS question_count,
       COALESCE(
         ARRAY_AGG(DISTINCT q.difficulty) FILTER (WHERE q.difficulty IS NOT NULL),
         ARRAY[]::text[]
       ) AS difficulties
     FROM decks d
     LEFT JOIN deck_questions dq ON dq.deck_id = d.id
     LEFT JOIN questions q ON q.id = dq.question_id
     WHERE d.code = $1
     GROUP BY d.id, d.code, d.name`,
    [code],
  );
  if (rows.length === 0) {
    throw new DeckError(404, 'DECK_NOT_FOUND', 'Não existe nenhum baralho com esse código.');
  }
  const row = rows[0];
  const order = ['facil', 'intermedia', 'dificil'];
  const difficulties = order.filter((d) => (row.difficulties || []).includes(d));
  return {
    code: row.code,
    name: row.name,
    questionCount: row.question_count,
    difficulties,
  };
}

/** Lê o dono e o hash do token de um baralho, sem perguntas. Null se o código não existir. */
async function loadDeckAuth(pool, code) {
  const { rows } = await pool.query(
    `SELECT d.id, d.code, d.name, d.owner_id, o.token_hash
     FROM decks d
     JOIN deck_owners o ON o.id = d.owner_id
     WHERE d.code = $1`,
    [code],
  );
  return rows[0] ?? null;
}

/**
 * Confirma o token de edição. 404 se o código não existe; 401 se o token falta; 403 se é inválido.
 * Em 401/403 não devolve dados do baralho.
 */
export async function authorizeDeckEditor(pool, code, editToken) {
  const deck = await loadDeckAuth(pool, code);
  if (!deck) {
    throw new DeckError(404, 'DECK_NOT_FOUND', 'Não existe nenhum baralho com esse código.');
  }
  if (typeof editToken !== 'string' || editToken.length === 0) {
    throw new DeckError(401, 'UNAUTHORIZED', 'É preciso o token de edição no cabeçalho Authorization.');
  }
  const providedHash = hashEditToken(editToken);
  if (!hashesEqual(providedHash, deck.token_hash)) {
    throw new DeckError(403, 'FORBIDDEN', 'O token de edição não é válido.');
  }
  return deck;
}

/** Lê as perguntas e as 3 pistas de um baralho, pela posição. */
async function loadDeckQuestions(pool, deckId) {
  const { rows } = await pool.query(
    `SELECT
       q.id,
       q.prompt,
       q.answer,
       q.difficulty,
       dq.position,
       h.position AS hint_position,
       h.text AS hint_text
     FROM deck_questions dq
     JOIN questions q ON q.id = dq.question_id
     LEFT JOIN question_hints h ON h.question_id = q.id
     WHERE dq.deck_id = $1
     ORDER BY dq.position ASC, h.position ASC`,
    [deckId],
  );
  const byId = new Map();
  for (const row of rows) {
    let question = byId.get(row.id);
    if (!question) {
      question = {
        prompt: row.prompt,
        answer: row.answer,
        difficulty: row.difficulty,
        hints: ['', '', ''],
      };
      byId.set(row.id, question);
    }
    if (row.hint_position >= 1 && row.hint_position <= 3) {
      question.hints[row.hint_position - 1] = row.hint_text;
    }
  }
  return [...byId.values()];
}

/**
 * Baralho completo para o editor. Exige token válido (timingSafeEqual sobre o hash).
 * 404 se o código não existe; 401/403 se o token falta ou é inválido, sem dados do baralho.
 */
export async function getDeckForEditor(pool, code, editToken) {
  const deck = await authorizeDeckEditor(pool, code, editToken);
  const questions = await loadDeckQuestions(pool, deck.id);
  return {
    code: deck.code,
    name: deck.name,
    questionCount: questions.length,
    difficulties: uniqueDifficulties(questions),
    questions,
  };
}

/**
 * Substitui o nome e as perguntas do baralho. As perguntas antigas do dono são apagadas
 * na mesma transação, para não ficarem órfãs depois de se cortar a ligação em deck_questions.
 */
export async function updateDeck(pool, code, editToken, { name, questions }) {
  const deck = await authorizeDeckEditor(pool, code, editToken);
  await withTransaction(pool, async (client) => {
    await client.query('UPDATE decks SET name = $1, updated_at = NOW() WHERE id = $2', [name, deck.id]);
    // Primeiro corta a ligação; a seguir apaga as perguntas próprias deste dono (as pistas caem em CASCADE).
    await client.query('DELETE FROM deck_questions WHERE deck_id = $1', [deck.id]);
    await client.query('DELETE FROM questions WHERE owner_id = $1', [deck.owner_id]);
    await insertDeckQuestions(client, { deckId: deck.id, ownerId: deck.owner_id, questions });
  });
  return {
    code: deck.code,
    name,
    questionCount: questions.length,
    difficulties: uniqueDifficulties(questions),
  };
}

/**
 * Apaga o dono do baralho numa transação. O CASCADE remove o baralho, as perguntas,
 * as pistas e as ligações. O token é validado antes de qualquer escrita.
 */
export async function deleteDeck(pool, code, editToken) {
  const deck = await authorizeDeckEditor(pool, code, editToken);
  await withTransaction(pool, async (client) => {
    await client.query('DELETE FROM deck_owners WHERE id = $1', [deck.owner_id]);
  });
}
