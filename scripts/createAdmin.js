'use strict';
/**
 * Creates (or promotes) the first administrator. There is deliberately no web route for this.
 *   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a-strong-password' ADMIN_NAME='Your Name' npm run create-admin
 * An existing account with that email is promoted to ADMIN with all permissions (its password is left unchanged).
 */
const bcrypt = require('bcryptjs');
const db = require('../server/config/db');
const { runMigrations } = require('../database/migrate');

(async () => {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  const name = process.env.ADMIN_NAME || 'QejaniLink Admin';
  if (!email || !email.includes('@')) throw new Error('Set ADMIN_EMAIL to a valid email address.');
  await runMigrations({ db, log: () => {} });
  const existing = await db.query('SELECT id FROM users WHERE lower(email) = $1', [email]);
  if (existing.rows[0]) {
    await db.query(`UPDATE users SET role = 'ADMIN', admin_permissions = ARRAY['*'], status = 'ACTIVE', token_version = token_version + 1 WHERE id = $1`, [existing.rows[0].id]);
    console.log(`Promoted existing account ${email} to ADMIN.`);
  } else {
    if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) throw new Error('Set ADMIN_PASSWORD (at least 10 characters, with letters and numbers).');
    await db.query(`INSERT INTO users (email, password_hash, full_name, role, admin_permissions) VALUES ($1,$2,$3,'ADMIN',ARRAY['*'])`, [email, await bcrypt.hash(password, 12), name]);
    console.log(`Created admin account ${email}.`);
  }
  await db.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
