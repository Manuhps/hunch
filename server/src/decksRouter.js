/**
 * Rotas HTTP dos baralhos personalizados permanentes.
 * O JSON fica limitado a 64 KB só neste prefixo. O token de edição vai só no cabeçalho
 * Authorization: Bearer, nunca na query string. Sem pool, todas as rotas respondem 503.
 */
import { Router, json } from 'express';
import {
  DeckError,
  createDeck,
  deleteDeck,
  getDeckForEditor,
  getDeckSummaryByCode,
  isValidDeckCode,
  updateDeck,
} from './db/deckRepository.js';
import { safeDbErrorMessage } from './db/pool.js';
import { RateLimiter, clientIpFromRequest, sanitizePayload } from './security.js';
import { GameError } from './game/Room.js';

const DIFFICULTIES = new Set(['facil', 'intermedia', 'dificil']);
const JSON_LIMIT = '64kb';

/** Resposta JSON uniforme, com Cache-Control nas escritas e no editor. */
function sendJson(res, status, body, { noStore = false } = {}) {
  if (noStore) res.setHeader('Cache-Control', 'no-store');
  return res.status(status).json(body);
}

/** 503 quando não há PostgreSQL disponível para os baralhos. */
function sendUnavailable(res) {
  return sendJson(res, 503, {
    ok: false,
    code: 'DB_UNAVAILABLE',
    error: 'Os baralhos personalizados não estão disponíveis porque a base de dados não está ligada.',
  });
}

/** Lê o token só do cabeçalho Authorization: Bearer. A query string é ignorada de propósito. */
export function readBearerToken(req) {
  const header = req.headers?.authorization;
  if (typeof header !== 'string') return null;
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header);
  return match ? match[1] : null;
}

/** Texto obrigatório, já cortado, com comprimento entre min e max. */
function requireTrimmed(value, { min, max, message }) {
  if (typeof value !== 'string') {
    throw new DeckError(400, 'INVALID_DECK', message);
  }
  const text = value.trim();
  if (text.length < min || text.length > max) {
    throw new DeckError(400, 'INVALID_DECK', message);
  }
  return text;
}

/**
 * Valida o corpo de criação ou edição: nome, 1 a 50 perguntas, 3 pistas cada.
 * Reutiliza sanitizePayload para rejeitar arrays, tipos primitivos e chaves perigosas.
 */
export function validateDeckPayload(payload) {
  // No HTTP, um corpo em falta não é um objeto vazio aceite: sanitizePayload(null) devolveria {}.
  if (payload === undefined || payload === null) {
    throw new DeckError(400, 'INVALID_PAYLOAD', 'Pedido inválido.');
  }
  let body;
  try {
    body = sanitizePayload(payload);
  } catch (err) {
    if (err instanceof GameError) {
      throw new DeckError(400, 'INVALID_PAYLOAD', 'Pedido inválido.');
    }
    throw err;
  }

  const name = requireTrimmed(body.name, {
    min: 1,
    max: 60,
    message: 'O nome do baralho tem de ter entre 1 e 60 caracteres.',
  });

  if (!Array.isArray(body.questions) || body.questions.length < 1 || body.questions.length > 50) {
    throw new DeckError(400, 'INVALID_DECK', 'O baralho tem de ter entre 1 e 50 perguntas.');
  }

  const questions = body.questions.map((raw, index) => {
    let question;
    try {
      question = sanitizePayload(raw);
    } catch (err) {
      if (err instanceof GameError) {
        throw new DeckError(400, 'INVALID_PAYLOAD', 'Pedido inválido.');
      }
      throw err;
    }
    const n = index + 1;
    const prompt = requireTrimmed(question.prompt, {
      min: 1,
      max: 240,
      message: 'A pergunta ' + n + ' tem de ter entre 1 e 240 caracteres.',
    });
    const answer = requireTrimmed(question.answer, {
      min: 1,
      max: 120,
      message: 'A resposta da pergunta ' + n + ' tem de ter entre 1 e 120 caracteres.',
    });
    if (!DIFFICULTIES.has(question.difficulty)) {
      throw new DeckError(400, 'INVALID_DECK', 'A dificuldade da pergunta ' + n + ' tem de ser facil, intermedia ou dificil.');
    }
    if (!Array.isArray(question.hints) || question.hints.length !== 3) {
      throw new DeckError(400, 'INVALID_DECK', 'A pergunta ' + n + ' tem de ter exatamente 3 pistas.');
    }
    const hints = question.hints.map((hint, hintIndex) =>
      requireTrimmed(hint, {
        min: 1,
        max: 200,
        message: 'A pista ' + (hintIndex + 1) + ' da pergunta ' + n + ' tem de ter entre 1 e 200 caracteres.',
      }),
    );
    return { prompt, answer, difficulty: question.difficulty, hints };
  });

  return { name, questions };
}

/** Recusa códigos com formato inválido antes de ir à base. */
function requireDeckCode(code) {
  if (!isValidDeckCode(code)) {
    throw new DeckError(400, 'INVALID_CODE', 'O código do baralho não é válido.');
  }
  return code;
}

/** Middleware de rate limit de escrita por IP, com Retry-After em 429. */
function writeRateLimit(limiter) {
  return (req, res, next) => {
    const ip = req.ip || clientIpFromRequest(req);
    const check = limiter.hit(ip);
    if (!check.allowed) {
      res.setHeader('Retry-After', String(check.retryAfterSec));
      return sendJson(res, 429, {
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Demasiados pedidos. Aguarda uns segundos e tenta novamente.',
      });
    }
    return next();
  };
}

/**
 * Cria o router /api/decks. Recebe o pool (ou null), a configuração e o DATABASE_URL só para limpar logs.
 * Devolve também os limitadores, para o sweep no fecho da aplicação.
 */
export function createDecksRouter({ pool = null, config, databaseUrl = '' } = {}) {
  const router = Router();
  const createLimiter = new RateLimiter({
    max: config.deckCreateRateLimitMax,
    windowMs: config.deckCreateRateLimitWindowMs,
  });
  const writeLimiter = new RateLimiter({
    max: config.deckWriteRateLimitMax,
    windowMs: config.deckWriteRateLimitWindowMs,
  });

  // Sem pool, qualquer pedido a /api/decks* falha já com 503, sem tentar ler JSON nem a base.
  router.use((req, res, next) => {
    if (!pool) return sendUnavailable(res);
    return next();
  });

  // Limite de 64 KB apenas neste router; o resto da app continua sem parser JSON.
  router.use(json({ limit: JSON_LIMIT }));
  router.use((err, _req, res, next) => {
    if (err?.type === 'entity.too.large' || err?.status === 413) {
      return sendJson(res, 413, {
        ok: false,
        code: 'PAYLOAD_TOO_LARGE',
        error: 'O pedido é demasiado grande.',
      });
    }
    if (err instanceof SyntaxError || err?.type === 'entity.parse.failed' || err?.status === 400) {
      return sendJson(res, 400, {
        ok: false,
        code: 'INVALID_JSON',
        error: 'O pedido não é JSON válido.',
      });
    }
    return next(err);
  });

  /** Encaminha erros de baralho e esconde falhas da base no log. */
  function handleError(err, res) {
    if (err instanceof DeckError) {
      return sendJson(res, err.status, { ok: false, code: err.code, error: err.message });
    }
    console.error('[decks] erro na base de dados:', safeDbErrorMessage(err, databaseUrl));
    return sendJson(res, 503, {
      ok: false,
      code: 'DB_UNAVAILABLE',
      error: 'Os baralhos personalizados não estão disponíveis porque a base de dados não está ligada.',
    });
  }

  router.post('/', writeRateLimit(createLimiter), async (req, res) => {
    try {
      const input = validateDeckPayload(req.body);
      const created = await createDeck(pool, input);
      return sendJson(
        res,
        201,
        {
          ok: true,
          code: created.code,
          name: created.name,
          questionCount: created.questionCount,
          difficulties: created.difficulties,
          editToken: created.editToken,
        },
        { noStore: true },
      );
    } catch (err) {
      return handleError(err, res);
    }
  });

  // O editor tem de ficar antes de /:code, senão "editor" seria lido como código.
  router.get('/:code/editor', async (req, res) => {
    try {
      const code = requireDeckCode(req.params.code);
      const token = readBearerToken(req);
      const deck = await getDeckForEditor(pool, code, token);
      return sendJson(res, 200, { ok: true, ...deck }, { noStore: true });
    } catch (err) {
      return handleError(err, res);
    }
  });

  router.get('/:code', async (req, res) => {
    try {
      const code = requireDeckCode(req.params.code);
      const summary = await getDeckSummaryByCode(pool, code);
      return sendJson(res, 200, { ok: true, ...summary });
    } catch (err) {
      return handleError(err, res);
    }
  });

  router.put('/:code', writeRateLimit(writeLimiter), async (req, res) => {
    try {
      const code = requireDeckCode(req.params.code);
      const token = readBearerToken(req);
      const input = validateDeckPayload(req.body);
      const updated = await updateDeck(pool, code, token, input);
      return sendJson(res, 200, { ok: true, ...updated }, { noStore: true });
    } catch (err) {
      return handleError(err, res);
    }
  });

  router.delete('/:code', writeRateLimit(writeLimiter), async (req, res) => {
    try {
      const code = requireDeckCode(req.params.code);
      const token = readBearerToken(req);
      await deleteDeck(pool, code, token);
      return sendJson(res, 200, { ok: true }, { noStore: true });
    } catch (err) {
      return handleError(err, res);
    }
  });

  return { router, createLimiter, writeLimiter };
}
