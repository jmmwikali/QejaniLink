'use strict';
/**
 * Database access layer. Exposes:
 *   query(text, params)  -> { rows, rowCount }
 *   tx(async (client) => ...)  -> runs fn inside BEGIN/COMMIT; client.query(text, params)
 *
 * Production/dev use `pg` with a small module-level pool that is reused by warm serverless
 * invocations. On Vercel, point DATABASE_URL at the Supabase *transaction pooler* (port 6543).
 * Only unnamed prepared statements are used, which is compatible with transaction pooling.
 *
 * Tests use PGlite (in-process PostgreSQL) via DB_DRIVER=pglite so the real SQL and migrations run.
 */
const config = require('./env');

let impl;
function getImpl() {
  if (impl) return impl;
  impl = config.dbDriver === 'pglite' ? require('./dbPglite') : require('./dbPg');
  return impl;
}

module.exports = {
  query: (text, params) => getImpl().query(text, params),
  tx: (fn) => getImpl().tx(fn),
  close: () => (impl ? impl.close() : Promise.resolve()),
  raw: () => getImpl(),
};
