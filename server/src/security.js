/**
 * Proteções de segurança do servidor: cabeçalhos HTTP (incluindo CSP), controlo de origem (CORS),
 * limitação de pedidos (rate limiting em memória com limpeza automática) e validação de payloads Socket.IO.
 */
import { GameError } from './game/Room.js';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ROOM_CODE_PATTERN = /^[A-Za-z0-9]{1,12}$/;

/**
 * Política de segurança de conteúdos (CSP):
 * as fontes do Hunch são servidas pelo próprio servidor, por isso não é preciso abrir domínios externos.
 */
export const CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self' ws: wss:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/** Middleware Express que aplica cabeçalhos de segurança em todas as respostas HTTP. */
export function securityHeadersMiddleware() {
  return (req, res, next) => {
    res.setHeader('Content-Security-Policy', CSP_HEADER);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    // HSTS apenas quando o pedido chega por HTTPS (incluindo atrás do proxy do Render).
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    if (req.secure || forwardedProto === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  };
}

/**
 * Bloqueia pedidos a ficheiros ou pastas ocultas (ex.: /.git/HEAD, /.env) em qualquer nível do caminho,
 * devolvendo 404 para não confirmar a existência de nada.
 */
export function blockHiddenPathsMiddleware() {
  return (req, res, next) => {
    let decoded = req.path;
    try {
      decoded = decodeURIComponent(req.path);
    } catch {
      return res.status(400).json({ ok: false, error: 'Pedido inválido.' });
    }
    const segments = decoded.split('/');
    if (segments.some((seg) => seg.startsWith('.') || seg.includes('\\'))) {
      return res.status(404).end();
    }
    return next();
  };
}

/** Extrai o IP do cliente de um pedido Express ou handshake do Socket.IO (respeitando proxy de confiança). */
export function clientIpFromRequest(req) {
  const forwarded = req?.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req?.ip || req?.socket?.remoteAddress || 'unknown';
}

/**
 * Limitador de taxa em memória por janela fixa (sliding/fixed window simples) com limpeza periódica
 * para evitar fugas de memória.
 */
export class RateLimiter {
  constructor({ max, windowMs, now = Date.now }) {
    this.max = max;
    this.windowMs = windowMs;
    this.now = now;
    this.buckets = new Map();
  }

  /** Regista uma tentativa para a chave; devolve { allowed, retryAfterSec }. */
  hit(key) {
    if (!this.max || this.max <= 0) return { allowed: true, retryAfterSec: 0 };
    const now = this.now();
    let entry = this.buckets.get(key);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 1, resetAt: now + this.windowMs };
      this.buckets.set(key, entry);
      return { allowed: true, retryAfterSec: 0 };
    }
    entry.count += 1;
    if (entry.count > this.max) {
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  /** Apaga entradas já expiradas para manter a memória controlada. */
  sweep() {
    const now = this.now();
    for (const [key, entry] of this.buckets) {
      if (now >= entry.resetAt) this.buckets.delete(key);
    }
  }
}

/** Middleware Express de rate limiting por IP. */
export function httpRateLimitMiddleware(limiter) {
  return (req, res, next) => {
    const ip = req.ip || clientIpFromRequest(req);
    const check = limiter.hit(ip);
    if (!check.allowed) {
      res.setHeader('Retry-After', String(check.retryAfterSec));
      return res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Demasiados pedidos. Aguarda uns segundos e tenta novamente.',
      });
    }
    return next();
  };
}

/**
 * Verifica se a origem de uma ligação WebSocket/CORS é permitida:
 * - sem cabeçalho Origin (ex.: clientes nativos/testes): permitido;
 * - se ALLOWED_ORIGINS estiver configurado: aceita essas origens e same-origin;
 * - por defeito: aceita same-origin e localhost/127.0.0.1 (para desenvolvimento local).
 */
export function isOriginAllowed(origin, reqHost, allowedOrigins = []) {
  if (!origin) return true;
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  // Same-origin (funciona automaticamente no Render e em qualquer domínio próprio).
  if (reqHost && parsed.host.toLowerCase() === String(reqHost).toLowerCase()) return true;
  if (allowedOrigins.length > 0) {
    return allowedOrigins.includes(parsed.origin.toLowerCase());
  }
  // Em desenvolvimento local (Vite noutra porta), permite localhost e 127.0.0.1.
  return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
}

/**
 * Valida que o payload de um evento Socket.IO é um objeto simples sem chaves perigosas
 * (proteção contra prototype pollution e payloads malformados).
 */
export function sanitizePayload(payload) {
  if (payload === undefined || payload === null) return {};
  if (typeof payload !== 'object' || Array.isArray(payload)) {
    throw new GameError('INVALID_PAYLOAD', 'Pedido inválido.');
  }
  const clean = Object.create(null);
  for (const key of Object.keys(payload)) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new GameError('INVALID_PAYLOAD', 'Pedido inválido.');
    }
    clean[key] = payload[key];
  }
  return clean;
}

/** Valida uma string opcional ou obrigatória com limite de tamanho. */
export function assertString(value, { maxLength = 64, required = false, code = 'INVALID_INPUT', message = 'Valor inválido.' } = {}) {
  if (value === undefined || value === null) {
    if (required) throw new GameError(code, message);
    return undefined;
  }
  if (typeof value !== 'string' || value.length > maxLength) {
    throw new GameError(code, message);
  }
  return value;
}

/** Valida o formato básico de um código de sala recebido do cliente. */
export function assertRoomCode(value) {
  const code = assertString(value, {
    maxLength: 16,
    required: true,
    code: 'ROOM_NOT_FOUND',
    message: 'Não existe nenhuma sala com esse código.',
  }).trim();
  if (!ROOM_CODE_PATTERN.test(code)) {
    throw new GameError('ROOM_NOT_FOUND', 'Não existe nenhuma sala com esse código.');
  }
  return code;
}
