import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.js'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/**/*.js'],
      // Berkas bootstrap yang butuh Postgres/Redis sungguhan diuji lewat docker compose.
      exclude: ['src/server.js', 'src/migrate.js'],
      thresholds: { lines: 70, statements: 70, functions: 70, branches: 60 },
    },
  },
});
