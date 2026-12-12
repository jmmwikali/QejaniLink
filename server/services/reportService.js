'use strict';
const db = require('../config/db');
const { notFound, conflict, badRequest } = require('../utils/http');
const { notifyAdmins } = require('./notificationService');

const TARGET_TABLE = { BUSINESS: 'businesses', LISTING: 'listings', REVIEW: 'reviews', USER: 'users', INTERACTION: 'interactions' };

async function create(user, { targetType, targetId, interactionId, reason, details }) {
  if (targetType !== 'OTHER') {
    if (!targetId) throw badRequest('Tell us what you are reporting');
    const t = await db.query(`SELECT 1 FROM ${TARGET_TABLE[targetType]} WHERE id = $1`, [targetId]);
    if (!t.rowCount) throw notFound('The item you are reporting could not be found');
  }
  if (interactionId) {
    const i = await db.query('SELECT 1 FROM interactions WHERE id = $1 AND customer_id = $2', [interactionId, user.id]);
    if (!i.rowCount) throw notFound('Interaction not found');
  }
  if (targetId) {
    const dup = await db.query(`SELECT 1 FROM reports WHERE reporter_id = $1 AND target_type = $2 AND target_id = $3 AND status IN ('OPEN','INVESTIGATING')`, [user.id, targetType, targetId]);
    if (dup.rowCount) throw conflict('You already have an open report about this. We are looking into it.');
  }
  return db.tx(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO reports (reporter_id, target_type, target_id, interaction_id, reason, details) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, status, created_at`,
      [user.id, targetType, targetId || null, interactionId || null, reason, details || '']);
    await notifyAdmins(c, { type: 'NEW_REPORT', title: 'New report', body: `${targetType}: ${reason}`, link: '/admin/reports' });
    return rows[0];
  });
}
async function listMine(userId) {
  const { rows } = await db.query('SELECT id, target_type, reason, status, resolution_note, created_at, resolved_at FROM reports WHERE reporter_id = $1 ORDER BY created_at DESC LIMIT 50', [userId]);
  return rows.map((r) => ({ id: r.id, targetType: r.target_type, reason: r.reason, status: r.status, resolutionNote: r.resolution_note, createdAt: r.created_at, resolvedAt: r.resolved_at }));
}
module.exports = { create, listMine };
