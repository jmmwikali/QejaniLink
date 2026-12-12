'use strict';
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const db = require('../config/db');
const { unauthorized, forbidden } = require('../utils/http');

const SESSION_COOKIE = 'ql_session';

function sessionCookieOptions() {
  return { httpOnly: true, sameSite: 'lax', secure: config.isProd, path: '/', domain: config.cookieDomain || undefined, maxAge: config.sessionDays * 24 * 3600 * 1000 };
}
function issueSession(res, user) {
  const token = jwt.sign({ sub: user.id, tv: user.token_version }, config.jwtSecret, { expiresIn: `${config.sessionDays}d`, algorithm: 'HS256' });
  res.cookie(SESSION_COOKIE, token, sessionCookieOptions());
}
function clearSession(res) {
  res.clearCookie(SESSION_COOKIE, { ...sessionCookieOptions(), maxAge: undefined });
}

/** Loads req.user from the session cookie when present and valid. Never throws for anonymous visitors. */
async function attachUser(req, res, next) {
  try {
    const token = req.cookies && req.cookies[SESSION_COOKIE];
    if (!token) return next();
    let payload;
    try { payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }); } catch (_) { clearSession(res); return next(); }
    const { rows } = await db.query(
      `SELECT id, email, full_name, phone, avatar_url, university_id, role, admin_permissions, status, token_version, created_at
         FROM users WHERE id = $1`, [payload.sub]);
    const u = rows[0];
    // token_version mismatch = session revoked (password reset, suspension, logout-everywhere)
    if (!u || u.status !== 'ACTIVE' || u.token_version !== payload.tv) { clearSession(res); return next(); }
    req.user = u;
    next();
  } catch (err) { next(err); }
}

const requireAuth = (req, res, next) => (req.user ? next() : next(unauthorized()));

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return next(unauthorized());
  if (!roles.includes(req.user.role)) return next(forbidden());
  next();
};

/** Admin gate. permission = key like 'users'; users with '*' pass every check. */
const requireAdmin = (permission) => (req, res, next) => {
  if (!req.user) return next(unauthorized());
  if (req.user.role !== 'ADMIN') return next(forbidden('Administrator access required'));
  const perms = req.user.admin_permissions || [];
  if (permission && !perms.includes('*') && !perms.includes(permission)) return next(forbidden('Your admin account does not include this permission'));
  next();
};

module.exports = { attachUser, requireAuth, requireRole, requireAdmin, issueSession, clearSession, SESSION_COOKIE };
