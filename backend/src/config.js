// Validasi boot fail-fast: loadConfig melempar error bila variabel wajib kosong.
const REQUIRED = ['PORT', 'DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'REDIS_HOST', 'REDIS_PASSWORD'];

export function loadConfig(env = process.env) {
  const missing = REQUIRED.filter((key) => !env[key]);
  if (missing.length) {
    throw new Error('variabel lingkungan wajib belum diisi: ' + missing.join(', '));
  }
  return {
    port: Number(env.PORT),
    db: {
      host: env.DB_HOST,
      port: Number(env.DB_PORT || 5432),
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      database: env.DB_NAME,
    },
    redis: { host: env.REDIS_HOST, password: env.REDIS_PASSWORD },
    // Metadata build, diisi lewat build-arg Docker (lihat backend/Dockerfile).
    version: {
      number: env.APP_VERSION || 'dev',
      commit: env.GIT_SHA || 'unknown',
      builtAt: env.BUILD_TIME || 'unknown',
    },
    // Endpoint diagnostik (simulasi beban) hanya aktif bila dinyalakan eksplisit.
    diagnosticsEnabled: env.ENABLE_DIAGNOSTICS === 'true',
  };
}
