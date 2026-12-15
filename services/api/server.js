const express = require('express'); const { Pool } = require('pg'); const { createClient } = require('redis');
const cfg = require('./config');
const pool = new Pool(cfg.db);
const redis = createClient({ socket: { host: cfg.redis.host }, password: cfg.redis.password });
redis.on('error', e => console.error('redis error', e.message));
const app = express(); app.use(express.json());
app.get('/healthz/live', (_q, r) => r.json({ status: 'alive' }));
app.get('/healthz/ready', async (_q, r) => {
  try { await pool.query('SELECT 1'); await redis.ping(); r.json({ status: 'ready', db: 'ok', redis: 'ok' }); }
  catch (e) { r.status(503).json({ status: 'not-ready', error: e.message }); }
});
app.get('/api/orders', async (_q, r) => { const x = await pool.query('SELECT * FROM orders ORDER BY id DESC LIMIT 50'); r.json({ total: x.rowCount, orders: x.rows }); });
app.post('/api/orders', async (q, r) => {
  const { customer, item, qty } = q.body || {};
  if (!customer || !item || !(qty > 0)) return r.status(400).json({ error: 'customer, item, qty (>0) wajib' });
  const x = await pool.query('INSERT INTO orders(customer,item,qty) VALUES($1,$2,$3) RETURNING *', [customer, item, qty]);
  await redis.lPush('orders:queue', String(x.rows[0].id));
  r.status(201).json(x.rows[0]);
});
redis.connect().then(() => app.listen(cfg.port, () => console.log('api listening on ' + cfg.port)));
