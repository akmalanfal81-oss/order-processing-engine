const { Pool } = require('pg'); const { createClient } = require('redis');
const REQ = ['DB_HOST','DB_USER','DB_PASSWORD','DB_NAME','REDIS_HOST','REDIS_PASSWORD'];
const miss = REQ.filter(k => !process.env[k]);
if (miss.length) { console.error('FATAL: variabel wajib kosong: ' + miss.join(', ')); process.exit(1); }
const pool = new Pool({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 5432), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
const redis = createClient({ socket: { host: process.env.REDIS_HOST }, password: process.env.REDIS_PASSWORD });
(async () => {
  await redis.connect(); console.log('worker siap menunggu antrian orders:queue');
  for (;;) {
    const res = await redis.brPop('orders:queue', 5);
    if (!res) continue;
    await pool.query("UPDATE orders SET status='PROCESSED' WHERE id=$1", [Number(res.element)]);
    console.log('order diproses: ' + res.element);
  }
})().catch(e => { console.error(e); process.exit(1); });
