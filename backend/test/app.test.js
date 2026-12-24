import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';

function makeApp(overrides = {}) {
  const pool = { query: vi.fn().mockResolvedValue({ rowCount: 0, rows: [] }) };
  const redis = { ping: vi.fn().mockResolvedValue('PONG'), lPush: vi.fn().mockResolvedValue(1) };
  const config = { diagnosticsEnabled: false, version: { number: 'test', commit: 'abc', builtAt: 'now' } };
  const deps = { pool, redis, config: { ...config, ...overrides } };
  return { app: createApp(deps), pool, redis };
}

describe('health check', () => {
  it('GET /healthz/live mengembalikan 200 alive beserta metadata rilis', async () => {
    const { app } = makeApp();
    const res = await request(app).get('/healthz/live');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'alive', version: 'test', commit: 'abc', builtAt: 'now' });
  });

  it('GET /healthz/ready 200 saat DB dan Redis sehat', async () => {
    const { app } = makeApp();
    const res = await request(app).get('/healthz/ready');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ready', db: 'ok', redis: 'ok' });
  });

  it('GET /healthz/ready 503 saat DB gagal', async () => {
    const { app, pool } = makeApp();
    pool.query.mockRejectedValueOnce(new Error('db down'));
    const res = await request(app).get('/healthz/ready');
    expect(res.status).toBe(503);
    expect(res.body.status).toBe('not-ready');
    expect(res.body.error).toBe('db down');
  });
});

describe('orders', () => {
  it('GET /api/v1/orders mengembalikan daftar order', async () => {
    const { app, pool } = makeApp();
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 7, customer: 'Akmal' }] });
    const res = await request(app).get('/api/v1/orders');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.orders[0].id).toBe(7);
  });

  it('rute lama /api/orders tetap berfungsi', async () => {
    const { app } = makeApp();
    const res = await request(app).get('/api/orders');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
  });

  it('POST /api/v1/orders membuat order dan memasukkannya ke antrian', async () => {
    const { app, pool, redis } = makeApp();
    pool.query.mockResolvedValueOnce({ rows: [{ id: 42, customer: 'Akmal', item: 'Kopi', qty: 2 }] });
    const res = await request(app).post('/api/v1/orders').send({ customer: 'Akmal', item: 'Kopi', qty: 2 });
    expect(res.status).toBe(201);
    expect(res.body.id).toBe(42);
    expect(redis.lPush).toHaveBeenCalledWith('orders:queue', '42');
  });

  it('POST /api/v1/orders menolak input tidak valid dengan 400', async () => {
    const { app, pool } = makeApp();
    for (const body of [{}, { customer: 'A', item: 'B', qty: 0 }, { customer: 'A', item: 'B', qty: 1.5 }, { item: 'B', qty: 1 }]) {
      const res = await request(app).post('/api/v1/orders').send(body);
      expect(res.status).toBe(400);
    }
    expect(pool.query).not.toHaveBeenCalled();
  });

  it('POST dengan JSON rusak mengembalikan 400', async () => {
    const { app } = makeApp();
    const res = await request(app).post('/api/v1/orders').set('Content-Type', 'application/json').send('{rusak');
    expect(res.status).toBe(400);
  });

  it('kegagalan database menghasilkan 500', async () => {
    const { app, pool } = makeApp();
    pool.query.mockRejectedValueOnce(new Error('boom'));
    const res = await request(app).get('/api/v1/orders');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('internal server error');
  });

  it('kegagalan insert menghasilkan 500', async () => {
    const { app, pool } = makeApp();
    pool.query.mockRejectedValueOnce(new Error('insert gagal'));
    const res = await request(app).post('/api/v1/orders').send({ customer: 'A', item: 'B', qty: 1 });
    expect(res.status).toBe(500);
  });
});

describe('metrics', () => {
  it('GET /metrics memuat metrik proses dan metrik HTTP', async () => {
    const { app } = makeApp();
    await request(app).get('/healthz/live');
    const res = await request(app).get('/metrics');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/plain/);
    expect(res.text).toContain('process_cpu_seconds_total');
    expect(res.text).toContain('nodejs_heap_size_used_bytes');
    expect(res.text).toContain('http_requests_total');
    expect(res.text).toContain('route="/healthz/live"');
  });

  it('rute tidak dikenal dicatat sebagai unmatched', async () => {
    const { app } = makeApp();
    const missing = await request(app).get('/tidak-ada');
    expect(missing.status).toBe(404);
    const res = await request(app).get('/metrics');
    expect(res.text).toContain('route="unmatched"');
  });
});

describe('diagnostics', () => {
  it('endpoint cpu-stress tidak tersedia saat dinonaktifkan', async () => {
    const { app } = makeApp({ diagnosticsEnabled: false });
    const res = await request(app).post('/api/v1/diagnostics/cpu-stress').send({});
    expect(res.status).toBe(404);
  });

  it('endpoint cpu-stress menjalankan simulasi lalu menolak permintaan kedua', async () => {
    const { app } = makeApp({ diagnosticsEnabled: true });
    const first = await request(app).post('/api/v1/diagnostics/cpu-stress').send({ seconds: 1 });
    expect(first.status).toBe(202);
    expect(first.body).toEqual({ status: 'started', durationSeconds: 1 });
    const second = await request(app).post('/api/v1/diagnostics/cpu-stress').send({ seconds: 1 });
    expect(second.status).toBe(409);
  });
});
