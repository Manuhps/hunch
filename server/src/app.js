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

export function createApp({ config = loadConfig(), bankPath = defaultBankPath } = {}) {
  const bank = loadBank(bankPath);
  const manager = new RoomManager({ bank, config });

  const app = express();
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: manager.rooms.size, questions: bank.length });
  });

  // In production the server also serves the built Vue app.
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('/', (_req, res) => res.sendFile('index.html', { root: clientDist }));
  }

  const httpServer = createServer(app);
  const io = new Server(httpServer);
  const stopTicker = registerSocketHandlers(io, manager);
  const stopSweeper = manager.startSweeper();

  function close() {
    stopTicker();
    stopSweeper();
    for (const room of manager.rooms.values()) room.destroy();
    io.close();
  }

  return { app, httpServer, io, manager, config, bank, close };
}
