import { Worker } from 'node:worker_threads';

export const DEFAULT_SECONDS = 90;
export const MAX_SECONDS = 300;

// Pembakar CPU dijalankan di worker thread supaya event loop API tetap
// responsif (endpoint /metrics dan /healthz tetap bisa di-scrape saat beban tinggi).
const BURN_CODE =
  "const { workerData } = require('node:worker_threads');" +
  'const end = Date.now() + workerData;' +
  'while (Date.now() < end) { Math.sqrt(Math.random() * 1e6); }';

let active = null;

export function isStressActive() {
  return active !== null;
}

export function normalizeSeconds(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_SECONDS;
  return Math.min(Math.floor(n), MAX_SECONDS);
}

// Mengembalikan false bila simulasi sebelumnya masih berjalan.
export function startCpuStress(durationMs) {
  if (active) return false;
  const worker = new Worker(BURN_CODE, { eval: true, workerData: durationMs });
  const release = () => {
    active = null;
  };
  worker.once('exit', release);
  worker.once('error', release);
  worker.unref();
  active = worker;
  return true;
}
