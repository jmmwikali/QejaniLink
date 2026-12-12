'use strict';
// Double-submit cookie CSRF protection. The session cookie is HttpOnly + SameSite=Lax; this adds a second layer.
const crypto = require('crypto');
const config = require('../config/env');

const CSRF_COOKIE = 'ql_csrf';
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

function cookieOptions() {
  return { httpOnly: false, sameSite: 'lax', secure: config.isProd, path: '/', domain: config.cookieDomain || undefined, maxAge: 30 * 24 * 3600 * 1000 };
}

function csrf(req, res, next) {
  let token = req.cookies && req.cookies[CSRF_COOKIE];
  if (!token) {
    token = crypto.randomBytes(24).toString('hex');
    res.cookie(CSRF_COOKIE, token, cookieOptions());
    req.cookies[CSRF_COOKIE] = token;
  }
  req.csrfToken = token;
  if (SAFE.has(req.method)) return next();
  const header = req.get('x-csrf-token');
  const a = Buffer.from(header || '');
  const b = Buffer.from(token);
  if (!header || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({ success: false, message: 'Security check failed. Refresh the page and try again.' });
  }
  next();
}

module.exports = { csrf, CSRF_COOKIE };
