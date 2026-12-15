// Validasi boot fail-fast: proses berhenti bila variabel wajib kosong.
const REQUIRED = ['PORT','DB_HOST','DB_USER','DB_PASSWORD','DB_NAME','REDIS_HOST','REDIS_PASSWORD'];
const missing = REQUIRED.filter(k => !process.env[k]);
if (missing.length) {
  console.error('FATAL: variabel lingkungan wajib belum diisi: ' + missing.join(', '));
  process.exit(1);
}
module.exports = {
  port: Number(process.env.PORT),
  db: { host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 5432), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME },
  redis: { host: process.env.REDIS_HOST, password: process.env.REDIS_PASSWORD },
};
