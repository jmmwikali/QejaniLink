'use strict';
const { Pool, types } = require('pg');
const config = require('./env');

// Return DATE columns as plain 'YYYY-MM-DD' strings (avoids timezone shifts).
types.setTypeParser(1082, (v) => v);

let pool;
function getPool() {
  if (pool) return pool;
  const local = /localhost|127\.0\.0\.1/.test(config.databaseUrl);
  pool = new Pool({
    connectionString: config.databaseUrl,
    max: config.databasePoolMax,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 8000,
    ssl: local ? false : { rejectUnauthorized: false },
  });
  pool.on('error', (err) => console.error('[db] idle client error', err.message));
  return pool;
}

async function query(text, params) {
  const res = await getPool().query(text, params);
  return { rows: res.rows, rowCount: res.rowCount };
}

async function tx(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const wrapped = {
      query: async (text, params) => {
        const r = await client.query(text, params);
        return { rows: r.rows, rowCount: r.rowCount };
      },
    };
    const result = await fn(wrapped);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ }
    throw err;
  } finally {
    client.release();
  }
}

async function close() {
  if (pool) { await pool.end(); pool = null; }
}

module.exports = { query, tx, close };
