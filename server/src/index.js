/**
 * Ponto de entrada do servidor: escolhe o banco de perguntas (PostgreSQL se DATABASE_URL estiver definida,
 * senão o JSON, com o JSON como alternativa se a base falhar), cria a aplicação e põe-na a ouvir em todas
 * as interfaces de rede, para que os telemóveis na mesma rede Wi-Fi consigam ligar-se.
 */
import { networkInterfaces } from 'node:os';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { openPersistentPool, resolveInitialBank } from './db/bankRepository.js';

const config = loadConfig();

// Lê o banco uma única vez no arranque; o Pool dessa leitura é fechado logo a seguir.
const { bank, source: bankSource } = await resolveInitialBank({
  databaseUrl: config.databaseUrl,
  databaseSsl: config.databaseSsl,
});

// Pool persistente só para os baralhos. Sem DATABASE_URL, ou se a base falhar, fica null e /api/decks responde 503.
const pool = await openPersistentPool({
  databaseUrl: config.databaseUrl,
  databaseSsl: config.databaseSsl,
});

const instance = createApp({ config, bank, bankSource, pool });
const { httpServer } = instance;

/** Endereços IPv4 da rede local, para os telemóveis na mesma Wi-Fi saberem onde se ligar. */
function lanAddresses() {
  return Object.values(networkInterfaces())
    .flat()
    .filter((net) => net && net.family === 'IPv4' && !net.internal)
    .map((net) => net.address);
}

/** Nome legível da origem do banco, para a mensagem de arranque. */
const SOURCE_LABEL = {
  postgres: 'PostgreSQL',
  json: 'ficheiro JSON',
  'json-fallback': 'ficheiro JSON (alternativa, o PostgreSQL não estava disponível)',
};

httpServer.listen(config.port, '0.0.0.0', () => {
  console.log('Hunch a correr com ' + bank.length + ' perguntas, origem: ' + (SOURCE_LABEL[bankSource] ?? bankSource) + '.');
  console.log('  Neste computador: http://localhost:' + config.port);
  for (const ip of lanAddresses()) console.log('  Na rede local:    http://' + ip + ':' + config.port);
});

/** Fecha o HTTP, o Socket.IO e o pool persistente quando o processo recebe SIGTERM ou SIGINT. */
async function shutdown(signal) {
  console.log('A encerrar (' + signal + ').');
  try {
    await Promise.resolve(instance.close());
    await new Promise((resolve) => httpServer.close(resolve));
  } catch (err) {
    console.error('[http] erro ao encerrar:', err?.message || 'erro desconhecido');
  }
  process.exit(0);
}

process.on('SIGTERM', () => {
  shutdown('SIGTERM');
});
process.on('SIGINT', () => {
  shutdown('SIGINT');
});

