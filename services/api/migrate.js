const fs = require('fs'); const path = require('path'); const { Client } = require('pg');
const cfg = require('./config');
(async () => {
  let c, lastErr;
  for (let i = 0; i < 20; i++) {
    try { c = new Client(cfg.db); await c.connect(); break; } catch (e) { lastErr = e; c = null; await new Promise(r => setTimeout(r, 2000)); }
  }
  if (!c) { console.error('migrasi gagal: tidak bisa konek DB', lastErr && lastErr.message); process.exit(1); }
  const dir = path.join(__dirname, 'migrations');
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
    await c.query(fs.readFileSync(path.join(dir, f), 'utf8'));
    console.log('migrasi diterapkan: ' + f);
  }
  await c.end();
})();
