import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

const baseEnv = {
  PORT: '3000',
  DB_HOST: 'postgres',
  DB_USER: 'orders_user',
  DB_PASSWORD: 'rahasia',
  DB_NAME: 'orders',
  REDIS_HOST: 'redis',
  REDIS_PASSWORD: 'rahasia',
};

describe('loadConfig', () => {
  it('membaca konfigurasi lengkap dan memberi nilai bawaan', () => {
    const config = loadConfig(baseEnv);
    expect(config.port).toBe(3000);
    expect(config.db.port).toBe(5432);
    expect(config.db.database).toBe('orders');
    expect(config.redis.host).toBe('redis');
    expect(config.version).toEqual({ number: 'dev', commit: 'unknown', builtAt: 'unknown' });
    expect(config.diagnosticsEnabled).toBe(false);
  });

  it('membaca metadata build dan saklar diagnostik', () => {
    const config = loadConfig({
      ...baseEnv,
      DB_PORT: '5433',
      APP_VERSION: '1.1.0',
      GIT_SHA: 'abc1234',
      BUILD_TIME: '2026-12-23T00:00:00Z',
      ENABLE_DIAGNOSTICS: 'true',
    });
    expect(config.db.port).toBe(5433);
    expect(config.version.number).toBe('1.1.0');
    expect(config.version.commit).toBe('abc1234');
    expect(config.diagnosticsEnabled).toBe(true);
  });

  it('gagal cepat bila variabel wajib kosong', () => {
    const env = { ...baseEnv };
    delete env.DB_PASSWORD;
    delete env.REDIS_HOST;
    expect(() => loadConfig(env)).toThrow(/DB_PASSWORD, REDIS_HOST/);
  });
});
