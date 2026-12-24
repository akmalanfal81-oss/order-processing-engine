import pg from 'pg';
import redisLib from 'redis';
import { loadConfig } from './config.js';
import { createApp } from './app.js';

let config;
try {
  config = loadConfig();
} catch (err) {
  console.error('FATAL: ' + err.message);
  process.exit(1);
}

const pool = new pg.Pool(config.db);
const redis = redisLib.createClient({
  socket: { host: config.redis.host },
  password: config.redis.password,
});
redis.on('error', (err) => console.error('redis error', err.message));
await redis.connect();

const server = createApp({ pool, redis, config }).listen(config.port, () => {
  console.log('api listening on ' + config.port);
});

// Penutupan rapi agar `docker stop` / rollback tidak menunggu timeout 10 detik.
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
