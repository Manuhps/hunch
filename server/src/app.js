/**
 * Monta a aplicação: HTTP (Express) e Socket.IO, o banco de perguntas, o gestor de salas
 * e as proteções de segurança (cabeçalhos, bloqueio de ficheiros ocultos, CORS e rate limiting).
 */
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { loadConfig } from './config.js';
import { loadBank } from './game/questions.js';
import { RoomManager } from './game/RoomManager.js';
import {
  RateLimiter,
  blockHiddenPathsMiddleware,
  httpRateLimitMiddleware,
  isOriginAllowed,
  securityHeadersMiddleware,
} from './security.js';
import { registerSocketHandlers } from './socket.js';
import { createDecksRouter } from './decksRouter.js';
import { safeDbErrorMessage } from './db/pool.js';

const defaultBankPath = fileURLToPath(new URL('../data/perguntas.json', import.meta.url));
const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));

/** Cria a aplicação sem a pôr a ouvir numa porta; o banco é validado aqui e, se estiver errado, o servidor nem arranca. */
export function createApp({ config = loadConfig(), bankPath = defaultBankPath, bank: providedBank, bankSource, pool = null } = {}) {
  // Se o arranque já carregou o banco (por exemplo do PostgreSQL), usa-o; senão lê o JSON como antes.
  // Continua síncrona, para os testes existentes que chamam createApp() diretamente não mudarem.
  const bank = providedBank ?? loadBank(bankPath);
  // Origem do banco, mostrada em /api/health: 'postgres', 'json' ou 'json-fallback'.
  const source = bankSource ?? 'json';
  const manager = new RoomManager({ bank, config });

  const app = express();
  // Esconde a assinatura do Express e confia no primeiro proxy (Render) para ler IP e HTTPS reais.
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const httpLimiter = new RateLimiter({
    max: config.httpRateLimitMax,
    windowMs: config.httpRateLimitWindowMs,
  });

  app.use(securityHeadersMiddleware());
  app.use(blockHiddenPathsMiddleware());
  app.use(httpRateLimitMiddleware(httpLimiter));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: manager.rooms.size, questions: bank.length, bankSource: source });
  });

  // Baralhos personalizados: JSON 64 KB, 503 sem pool, e rate limit próprio de escrita.
  const decks = createDecksRouter({ pool, config, databaseUrl: config.databaseUrl });
  app.use('/api/decks', decks.router);

  // Em produção o servidor também serve a app Vue já compilada, sem nunca expor ficheiros ocultos.
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist, { dotfiles: 'deny', index: false }));
    app.get('/', (_req, res) => res.sendFile('index.html', { root: clientDist }));
    // Páginas com URL próprio: ao recarregar, o servidor devolve a app e é o cliente que escolhe o ecrã.
    // Só estes caminhos; o Socket.IO (/socket.io) e a API (/api) não são afetados.
    for (const page of ['/regras', '/privacidade', '/termos', '/baralhos']) {
      app.get(page, (_req, res) => res.sendFile('index.html', { root: clientDist }));
    }
  }

  // Tratador de erros HTTP: nunca expõe stack traces ao cliente.
  app.use((err, _req, res, _next) => {
    console.error('[http] erro interno:', err?.message || 'erro desconhecido');
    res.status(500).json({ ok: false, code: 'INTERNAL', error: 'Ocorreu um erro inesperado.' });
  });

  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    // Limita o tamanho de cada mensagem recebida (16 KB chega folgadamente para eventos JSON do jogo).
    maxHttpBufferSize: config.maxHttpBufferSize ?? 16 * 1024,
    // Aceita apenas ligações da mesma origem, localhost em dev ou origens em ALLOWED_ORIGINS.
    allowRequest: (req, callback) => {
      const allowed = isOriginAllowed(req.headers.origin, req.headers.host, config.allowedOrigins);
      callback(allowed ? null : 'Origem não autorizada.', allowed);
    },
  });

  const stopSockets = registerSocketHandlers(io, manager, config);
  const stopSweeper = manager.startSweeper();
  const limitSweeper = setInterval(() => {
    httpLimiter.sweep();
    decks.createLimiter.sweep();
    decks.writeLimiter.sweep();
  }, 60_000);
  limitSweeper.unref?.();

  /** Pára os temporizadores, as salas, o Socket.IO e o pool persistente (útil nos testes e no SIGTERM). */
  function close() {
    stopSockets();
    stopSweeper();
    clearInterval(limitSweeper);
    decks.createLimiter.sweep();
    decks.writeLimiter.sweep();
    for (const room of manager.rooms.values()) room.destroy();
    io.close();
    // O pool só existe quando o arranque o abriu; os testes que chamam createApp() sem pool não são afetados.
    if (pool && typeof pool.end === 'function') {
      return pool.end().catch((err) => {
        console.error('[db] erro ao fechar o pool:', safeDbErrorMessage(err, config.databaseUrl));
      });
    }
    return Promise.resolve();
  }

  return { app, httpServer, io, manager, config, bank, close };
}
