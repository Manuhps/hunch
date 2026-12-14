import { networkInterfaces } from 'node:os';
import { createApp } from './app.js';

const { httpServer, config, bank } = createApp();

/** Local network IPv4 addresses, so phones on the same Wi-Fi know where to connect. */
function lanAddresses() {
  return Object.values(networkInterfaces())
    .flat()
    .filter((net) => net && net.family === 'IPv4' && !net.internal)
    .map((net) => net.address);
}

httpServer.listen(config.port, '0.0.0.0', () => {
  console.log('Quiz Buzzer a correr com ' + bank.length + ' perguntas.');
  console.log('  Neste computador: http://localhost:' + config.port);
  for (const ip of lanAddresses()) console.log('  Na rede local:    http://' + ip + ':' + config.port);
});
