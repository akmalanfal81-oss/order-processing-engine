import express from 'express';
import { createMetrics } from './metrics.js';
import { isStressActive, normalizeSeconds, startCpuStress } from './diagnostics.js';

// Semua dependensi (pool Postgres, klien Redis, konfigurasi) disuntikkan
// sehingga aplikasi dapat diuji tanpa database sungguhan.
export function createApp({ pool, redis, config }) {
  const app = express();
  const metrics = createMetrics();

  app.disable('x-powered-by');
  app.use(express.json());
  app.use(metrics.middleware);

  app.get('/healthz/live', (_req, res) => {
    // Metadata rilis: memudahkan memastikan versi yang sedang berjalan (juga setelah rollback).
    res.json({
      status: 'alive',
      version: config.version.number,
      commit: config.version.commit,
      builtAt: config.version.builtAt,
    });
  });

  app.get('/healthz/ready', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      await redis.ping();
      res.json({ status: 'ready', db: 'ok', redis: 'ok' });
    } catch (err) {
      res.status(503).json({ status: 'not-ready', error: err.message });
    }
  });

  app.get('/metrics', async (_req, res) => {
    res.set('Content-Type', metrics.register.contentType);
    res.end(await metrics.register.metrics());
  });

  const api = express.Router();

  api.get('/orders', async (_req, res, next) => {
    try {
      const result = await pool.query('SELECT * FROM orders ORDER BY id DESC LIMIT 50');
      res.json({ total: result.rowCount, orders: result.rows });
    } catch (err) {
      next(err);
    }
  });

  api.post('/orders', async (req, res, next) => {
    const { customer, item, qty } = req.body || {};
    if (!customer || !item || !Number.isInteger(qty) || qty <= 0) {
      return res.status(400).json({ error: 'customer, item, qty (bilangan bulat > 0) wajib' });
    }
    try {
      const result = await pool.query(
        'INSERT INTO orders(customer,item,qty) VALUES($1,$2,$3) RETURNING *',
        [customer, item, qty],
      );
      await redis.lPush('orders:queue', String(result.rows[0].id));
      res.status(201).json(result.rows[0]);
    } catch (err) {
      next(err);
    }
  });

  if (config.diagnosticsEnabled) {
    // Hanya untuk simulasi lonjakan beban pada lab. Nonaktif secara bawaan.
    api.post('/diagnostics/cpu-stress', (req, res) => {
      const seconds = normalizeSeconds(req.body && req.body.seconds);
      if (isStressActive() || !startCpuStress(seconds * 1000)) {
        return res.status(409).json({ status: 'busy', message: 'simulasi CPU sebelumnya masih berjalan' });
      }
      res.status(202).json({ status: 'started', durationSeconds: seconds });
    });
  }

  app.use('/api/v1', api);
  app.use('/api', api); // kompatibilitas rute lama (frontend Pertemuan 11)

  app.use((err, _req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'body JSON tidak valid' });
    }
    console.error('unhandled error:', err.message);
    res.status(500).json({ error: 'internal server error' });
  });

  return app;
}
