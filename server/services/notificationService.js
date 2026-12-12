'use strict';
const db = require('../config/db');

/** Creates an in-app notification. Architecture note: external push/email can be added by fanning out from here. */
async function notify(client, { userId, type, title, body = '', link = null, interactionId = null }) {
  await client.query(
    `INSERT INTO notifications (user_id, type, title, body, link, interaction_id) VALUES ($1,$2,$3,$4,$5,$6)`,
    [userId, type, title, body, link, interactionId]);
}
async function notifyBusiness(client, businessId, payload) {
  const { rows } = await client.query('SELECT user_id FROM business_members WHERE business_id = $1', [businessId]);
  for (const r of rows) await notify(client, { ...payload, userId: r.user_id });
}
async function notifyAdmins(client, payload) {
  const { rows } = await client.query(`SELECT id FROM users WHERE role = 'ADMIN' AND status = 'ACTIVE'`);
  for (const r of rows) await notify(client, { ...payload, userId: r.id });
}
async function list(userId, { page, pageSize, offset, unreadOnly }) {
  const where = unreadOnly ? 'AND read_at IS NULL' : '';
  const [items, total, unread] = await Promise.all([
    db.query(`SELECT id, type, title, body, link, interaction_id, read_at, created_at FROM notifications WHERE user_id = $1 ${where} ORDER BY created_at DESC LIMIT $2 OFFSET $3`, [userId, pageSize, offset]),
    db.query(`SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 ${where}`, [userId]),
    db.query('SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL', [userId]),
  ]);
  return { items: items.rows, total: total.rows[0].n, unread: unread.rows[0].n };
}
const unreadCount = async (userId) => (await db.query('SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL', [userId])).rows[0].n;
const markRead = (userId, id) => db.query('UPDATE notifications SET read_at = now() WHERE id = $1 AND user_id = $2 AND read_at IS NULL', [id, userId]);
const markAllRead = (userId) => db.query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [userId]);

module.exports = { notify, notifyBusiness, notifyAdmins, list, unreadCount, markRead, markAllRead };
