'use strict';
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../config/db');
const config = require('../config/env');
const { ApiError, conflict, unauthorized, forbidden, badRequest } = require('../utils/http');
const { sha256 } = require('../utils/strings');
const storage = require('./storage');
const mailer = require('./mailer');

const BCRYPT_ROUNDS = config.isTest ? 4 : 11;
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

const PUBLIC_FIELDS = 'id, email, full_name, phone, avatar_url, university_id, role, admin_permissions, status, created_at';
const publicUser = (u) => ({
  id: u.id, email: u.email, fullName: u.full_name, phone: u.phone, avatarUrl: u.avatar_url, universityId: u.university_id,
  role: u.role, adminPermissions: u.role === 'ADMIN' ? u.admin_permissions : [], createdAt: u.created_at,
});

async function register({ fullName, email, password, phone, universityId }) {
  if (universityId) {
    const u = await db.query('SELECT 1 FROM universities WHERE id = $1 AND is_active', [universityId]);
    if (!u.rowCount) throw badRequest('Choose an active university');
  }
  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  try {
    const { rows } = await db.query(
      `INSERT INTO users (email, password_hash, full_name, phone, university_id, role) VALUES ($1,$2,$3,$4,$5,'CUSTOMER') RETURNING ${PUBLIC_FIELDS}, token_version`,
      [email, hash, fullName, phone, universityId || null]);
    return rows[0];
  } catch (err) {
    if (err.code === '23505') throw conflict('An account with that email already exists');
    throw err;
  }
}

async function login({ email, password }) {
  const { rows } = await db.query(`SELECT ${PUBLIC_FIELDS}, password_hash, token_version FROM users WHERE lower(email) = lower($1)`, [email]);
  const u = rows[0];
  const valid = await bcrypt.compare(password, u ? u.password_hash : DUMMY_HASH); // constant-ish time even for unknown emails
  if (!u || !valid) throw unauthorized('Incorrect email or password');
  if (u.status !== 'ACTIVE') throw forbidden('This account has been suspended. Contact support for help.');
  await db.query('UPDATE users SET last_login_at = now() WHERE id = $1', [u.id]);
  return u;
}

async function updateProfile(userId, input) {
  if (input.universityId) {
    const u = await db.query('SELECT 1 FROM universities WHERE id = $1 AND is_active', [input.universityId]);
    if (!u.rowCount) throw badRequest('Choose an active university');
  }
  if (input.avatarUrl && !storage.isOwnUrl(input.avatarUrl)) throw badRequest('Upload the image through QejaniLink first');
  const map = { fullName: 'full_name', phone: 'phone', universityId: 'university_id', avatarUrl: 'avatar_url' };
  const sets = []; const vals = [];
  for (const [k, col] of Object.entries(map)) if (input[k] !== undefined) { vals.push(input[k]); sets.push(`${col} = $${vals.length}`); }
  if (!sets.length) throw badRequest('Nothing to update');
  vals.push(userId);
  const { rows } = await db.query(`UPDATE users SET ${sets.join(', ')}, updated_at = now() WHERE id = $${vals.length} RETURNING ${PUBLIC_FIELDS}`, vals);
  return rows[0];
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const { rows } = await db.query('SELECT password_hash FROM users WHERE id = $1', [userId]);
  if (!rows[0] || !(await bcrypt.compare(currentPassword, rows[0].password_hash))) throw new ApiError(400, 'Current password is incorrect');
  const hash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  const r = await db.query('UPDATE users SET password_hash = $1, token_version = token_version + 1, updated_at = now() WHERE id = $2 RETURNING token_version, id', [hash, userId]);
  return r.rows[0]; // caller re-issues the session so this device stays signed in
}

async function logoutEverywhere(userId) {
  await db.query('UPDATE users SET token_version = token_version + 1 WHERE id = $1', [userId]);
}

/** Always resolves without revealing whether the email exists. */
async function requestPasswordReset(email) {
  const { rows } = await db.query(`SELECT id, email, full_name FROM users WHERE lower(email) = lower($1) AND status = 'ACTIVE'`, [email]);
  const u = rows[0];
  if (!u) return;
  const raw = crypto.randomBytes(32).toString('hex');
  await db.query(`UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL`, [u.id]);
  await db.query(`INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1,$2, now() + ($3 || ' minutes')::interval)`, [u.id, sha256(raw), String(config.passwordResetMinutes)]);
  await mailer.sendPasswordReset({ to: u.email, name: u.full_name, link: `${config.frontendUrl}/reset-password?token=${raw}` });
}

async function resetPassword({ token, password }) {
  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  await db.tx(async (c) => {
    const { rows } = await c.query(
      `UPDATE password_reset_tokens SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING user_id`, [sha256(token)]);
    if (!rows[0]) throw badRequest('This reset link is invalid or has expired. Request a new one.');
    await c.query('UPDATE users SET password_hash = $1, token_version = token_version + 1, updated_at = now() WHERE id = $2', [hash, rows[0].user_id]);
  });
}

module.exports = { register, login, updateProfile, changePassword, logoutEverywhere, requestPasswordReset, resetPassword, publicUser, BCRYPT_ROUNDS };
