import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { loadConfig } from './config.js';

let config;
try {
  config = loadConfig();
} catch (err) {
  console.error('FATAL: ' + err.message);
  process.exit(1);
}

let client = null;
let lastError;
for (let attempt = 0; attempt < 20; attempt++) {
  try {
    client = new pg.Client(config.db);
    await client.connect();
    break;
  } catch (err) {
    lastError = err;
    client = null;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}
if (!client) {
  console.error('migrasi gagal: tidak bisa konek DB', lastError && lastError.message);
  process.exit(1);
}

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
  await client.query(fs.readFileSync(path.join(dir, file), 'utf8'));
  console.log('migrasi diterapkan: ' + file);
}
await client.end();
