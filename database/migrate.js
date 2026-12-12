'use strict';
/**
 * Applies numbered SQL migrations in database/migrations in order, once each.
 * Usage: npm run migrate
 * Each migration runs in its own transaction and is recorded in schema_migrations.
 */
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, 'migrations');

async function runMigrations({ db, log = console.log } = {}) {
  const database = db || require('../server/config/db');
  await database.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  const done = new Set((await database.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
  const files = fs.readdirSync(DIR).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();
  const applied = [];
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = fs.readFileSync(path.join(DIR, file), 'utf8');
    await database.tx(async (c) => {
      await c.query(sql);
      await c.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
    });
    applied.push(file);
    log(`applied ${file}`);
  }
  if (!applied.length) log('database is up to date');
  return applied;
}

module.exports = { runMigrations };

if (require.main === module) {
  runMigrations()
    .then(() => require('../server/config/db').close())
    .catch((err) => { console.error('Migration failed:', err.message); process.exit(1); });
}
