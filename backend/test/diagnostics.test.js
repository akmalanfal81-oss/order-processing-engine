import { describe, expect, it } from 'vitest';
import { DEFAULT_SECONDS, MAX_SECONDS, normalizeSeconds } from '../src/diagnostics.js';

describe('normalizeSeconds', () => {
  it('memakai nilai bawaan untuk input tidak valid', () => {
    expect(normalizeSeconds(undefined)).toBe(DEFAULT_SECONDS);
    expect(normalizeSeconds('abc')).toBe(DEFAULT_SECONDS);
    expect(normalizeSeconds(-5)).toBe(DEFAULT_SECONDS);
  });

  it('membatasi durasi maksimum dan membulatkan ke bawah', () => {
    expect(normalizeSeconds(10.9)).toBe(10);
    expect(normalizeSeconds(99999)).toBe(MAX_SECONDS);
  });
});
