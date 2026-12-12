'use strict';
// In-process PostgreSQL used by the automated tests. Not used in development or production.
const { PGlite } = require('@electric-sql/pglite');

let db;
let chain = Promise.resolve(); // PGlite has one connection: serialise transactions

function getDb() {
  if (!db) db = new PGlite();
  return db;
}
// Multi-statement SQL (migrations) has no params: use exec(), like pg's simple-query protocol.
async function run1(d, text, params) {
  if (params === undefined || (Array.isArray(params) && params.length === 0)) {
    if (/;\s*\S/.test(text.trim())) {
      const results = await d.exec(text);
      const last = results[results.length - 1] || { rows: [] };
      return last;
    }
  }
  return d.query(text, params);
}
function norm(r) {
  return { rows: r.rows, rowCount: r.affectedRows !== undefined && r.rows.length === 0 ? r.affectedRows : r.rows.length };
}

async function query(text, params) {
  // Wait for any open transaction to finish so statements never interleave inside it.
  const run = chain.then(() => run1(getDb(), text, params));
  chain = run.catch(() => {});
  return norm(await run);
}

function tx(fn) {
  const run = chain.then(async () => {
    const d = getDb();
    await d.exec('BEGIN');
    try {
      const client = { query: async (text, params) => norm(await run1(d, text, params)) };
      const result = await fn(client);
      await d.exec('COMMIT');
      return result;
    } catch (err) {
      try { await d.exec('ROLLBACK'); } catch (_) { /* ignore */ }
      throw err;
    }
  });
  chain = run.catch(() => {});
  return run;
}

async function exec(sql) { return getDb().exec(sql); }
async function close() { if (db) { await db.close(); db = null; } }

module.exports = { query, tx, exec, close };
