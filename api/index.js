'use strict';
// Vercel serverless entry. The Express app is exported as the request handler; vercel.json rewrites /api/* here.
// If required environment variables are missing the function answers with a clear (and safe) configuration error.
let app; let initError;
try { app = require('../server/app'); } catch (err) { initError = err; console.error('[boot]', err.message); }

module.exports = (req, res) => {
  if (initError) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ success: false, message: initError.isConfigError ? initError.message : 'Server failed to start' }));
  }
  return app(req, res);
};
