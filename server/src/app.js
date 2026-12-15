/**
 * Monta a aplicação: HTTP (Express) e Socket.IO, o banco de perguntas e o gestor de salas.
 * É usada pelo index.js e pelos testes, que podem passar outra configuração ou outro banco.
 */
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { loadConfig } from './config.js';
import { loadBank } from './game/questions.js';
import { RoomManager } from './game/RoomManager.js';
import { registerSocketHandlers } from './socket.js';

const defaultBankPath = fileURLToPath(new URL('../data/perguntas.json', import.meta.url));
const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));

/** Cria a aplicação sem a pôr a ouvir numa porta; o banco é validado aqui e, se estiver errado, o servidor nem arranca. */
export function createApp({ config = loadConfig(), bankPath = defaultBankPath } = {}) {
  const bank = loadBank(bankPath);
  const manager = new RoomManager({ bank, config });

  const app = express();
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: manager.rooms.size, questions: bank.length });
  });

  // Em produção o servidor também serve a app Vue já compilada, para os telemóveis só precisarem de um endereço.
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('/', (_req, res) => res.sendFile('index.html', { root: clientDist }));
    // Páginas com URL próprio: ao recarregar, o servidor devolve a app e é o cliente que escolhe o ecrã.
    // Só estes caminhos; o Socket.IO (/socket.io) e a API (/api) não são afetados.
    for (const page of ['/regras', '/privacidade', '/termos']) {
      app.get(page, (_req, res) => res.sendFile('index.html', { root: clientDist }));
    }
  }

  const httpServer = createServer(app);
  const io = new Server(httpServer);
  const stopTicker = registerSocketHandlers(io, manager);
  const stopSweeper = manager.startSweeper();

  /** Pára os temporizadores, as salas e o Socket.IO (útil nos testes). */
  function close() {
    stopTicker();
    stopSweeper();
    for (const room of manager.rooms.values()) room.destroy();
    io.close();
  }

  return { app, httpServer, io, manager, config, bank, close };
}
