import { fileURLToPath } from 'node:url';
import pg from 'pg';
import redisLib from 'redis';
import { loadConfig } from './config.js';

// Mengambil satu order dari antrian dan menandainya PROCESSED.
// Mengembalikan id order, atau null bila antrian kosong sampai timeout.
export async function processNext({ pool, redis }, timeoutSeconds = 5) {
  const item = await redis.brPop('orders:queue', timeoutSeconds);
  if (!item) return null;
  const id = Number(item.element);
  await pool.query("UPDATE orders SET status='PROCESSED' WHERE id=$1", [id]);
  return id;
}

async function main() {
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
  await redis.connect();
  console.log('worker siap menunggu antrian orders:queue');

  let running = true;
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => {
      running = false;
      setTimeout(() => process.exit(0), 3000).unref();
    });
  }
  while (running) {
    const id = await processNext({ pool, redis });
    if (id !== null) console.log('order diproses: ' + id);
  }
  process.exit(0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
