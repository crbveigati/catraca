import { config } from './config.js';
import { createPool, migrate, waitForDb } from './db.js';
import { seed } from './seed.js';
import { createApp } from './app.js';
import { startGatewayWorker } from './gateway-worker.js';

const pool = createPool(config.databaseUrl);
await waitForDb(pool);
await migrate(pool);
const created = await seed(pool);
console.log('seed: ' + created + ' conta(s) criada(s)');

const app = createApp({ pool, config });
// Entregador assíncrono das respostas do gateway simulado (F03).
const worker = startGatewayWorker(pool, config);
const server = app.listen(config.port, () => console.log('Catraca ouvindo na porta ' + config.port));

const shutdown = () => {
  worker.stop();
  server.close(() => pool.end().finally(() => process.exit(0)));
  setTimeout(() => process.exit(0), 3000).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
