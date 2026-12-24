import { describe, expect, it, vi } from 'vitest';
import { processNext } from '../src/worker.js';

describe('processNext', () => {
  it('menandai order PROCESSED dan mengembalikan id-nya', async () => {
    const redis = { brPop: vi.fn().mockResolvedValue({ key: 'orders:queue', element: '15' }) };
    const pool = { query: vi.fn().mockResolvedValue({}) };
    const id = await processNext({ pool, redis }, 1);
    expect(id).toBe(15);
    expect(redis.brPop).toHaveBeenCalledWith('orders:queue', 1);
    expect(pool.query).toHaveBeenCalledWith("UPDATE orders SET status='PROCESSED' WHERE id=$1", [15]);
  });

  it('mengembalikan null bila antrian kosong', async () => {
    const redis = { brPop: vi.fn().mockResolvedValue(null) };
    const pool = { query: vi.fn() };
    expect(await processNext({ pool, redis })).toBeNull();
    expect(pool.query).not.toHaveBeenCalled();
  });
});
