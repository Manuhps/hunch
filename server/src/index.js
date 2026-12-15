/**
 * Ponto de entrada do servidor: cria a aplicação e põe-na a ouvir em todas as interfaces de rede,
 * para que os telemóveis na mesma rede Wi-Fi consigam ligar-se.
 */
import { networkInterfaces } from 'node:os';
import { createApp } from './app.js';

const { httpServer, config, bank } = createApp();

/** Endereços IPv4 da rede local, para os telemóveis na mesma Wi-Fi saberem onde se ligar. */
function lanAddresses() {
  return Object.values(networkInterfaces())
    .flat()
    .filter((net) => net && net.family === 'IPv4' && !net.internal)
    .map((net) => net.address);
}

httpServer.listen(config.port, '0.0.0.0', () => {
  console.log('Hunch a correr com ' + bank.length + ' perguntas.');
  console.log('  Neste computador: http://localhost:' + config.port);
  for (const ip of lanAddresses()) console.log('  Na rede local:    http://' + ip + ':' + config.port);
});
