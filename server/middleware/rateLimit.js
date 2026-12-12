'use strict';
const rateLimit = require('express-rate-limit');
const config = require('../config/env');

// NOTE: express-rate-limit's default store is per-process memory. On Vercel each warm function instance keeps its own
// counters, so limits are best-effort. See docs/ARCHITECTURE.md for moving this to a shared store (e.g. Upstash Redis).
const noop = (req, res, next) => next();
function make(opts) {
  if (!config.rateLimitEnabled) return noop;
  return rateLimit({
    standardHeaders: true, legacyHeaders: false,
    handler: (req, res) => res.status(429).json({ success: false, message: 'Too many attempts. Please wait a few minutes and try again.' }),
    ...opts,
  });
}
module.exports = {
  apiLimiter: make({ windowMs: 60 * 1000, limit: 300 }),
  authLimiter: make({ windowMs: 15 * 60 * 1000, limit: 20 }),
  uploadLimiter: make({ windowMs: 10 * 60 * 1000, limit: 40 }),
  writeLimiter: make({ windowMs: 60 * 1000, limit: 60 }),
};
