'use strict';
const db = require('../config/db');
const { notFound, conflict, forbidden } = require('../utils/http');
const { notifyBusiness } = require('./notificationService');

/** Recomputes the cached business rating from VISIBLE reviews only. Call inside the same transaction as the change. */
async function recalcBusinessRating(client, businessId) {
  await client.query(
    `UPDATE businesses SET rating_avg = COALESCE((SELECT round(avg(rating)::numeric, 2) FROM reviews WHERE business_id = $1 AND status = 'VISIBLE'), 0),
                           rating_count = (SELECT count(*)::int FROM reviews WHERE business_id = $1 AND status = 'VISIBLE') WHERE id = $1`, [businessId]);
}

async function create(user, { interactionId, rating, body }) {
  return db.tx(async (c) => {
    const { rows } = await c.query('SELECT id, customer_id, business_id, listing_id, status, listing_title FROM interactions WHERE id = $1 FOR UPDATE', [interactionId]);
    const it = rows[0];
    if (!it || it.customer_id !== user.id) throw notFound('Interaction not found');
    if (it.status !== 'COMPLETED') throw forbidden('You can review a business after the provider marks the work completed');
    if ((await c.query('SELECT 1 FROM reviews WHERE interaction_id = $1', [interactionId])).rowCount) throw conflict('You have already reviewed this interaction');
    const r = await c.query('INSERT INTO reviews (interaction_id, customer_id, business_id, listing_id, rating, body) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, rating, body, created_at',
      [interactionId, user.id, it.business_id, it.listing_id, rating, body || '']);
    await recalcBusinessRating(c, it.business_id);
    await notifyBusiness(c, it.business_id, { type: 'NEW_REVIEW', title: `New ${rating}-star review`, body: it.listing_title, link: `/dashboard/interactions/${interactionId}`, interactionId });
    return { id: r.rows[0].id, rating: r.rows[0].rating, body: r.rows[0].body, createdAt: r.rows[0].created_at };
  });
}

async function listForBusiness(businessId, { pageSize, offset }) {
  const [items, total] = await Promise.all([
    db.query(`SELECT r.id, r.rating, r.body, r.created_at, u.full_name, l.title AS listing_title FROM reviews r JOIN users u ON u.id = r.customer_id LEFT JOIN listings l ON l.id = r.listing_id
               WHERE r.business_id = $1 AND r.status = 'VISIBLE' ORDER BY r.created_at DESC LIMIT $2 OFFSET $3`, [businessId, pageSize, offset]),
    db.query(`SELECT count(*)::int AS n FROM reviews WHERE business_id = $1 AND status = 'VISIBLE'`, [businessId]),
  ]);
  return { items: items.rows.map((r) => ({ id: r.id, rating: r.rating, body: r.body, createdAt: r.created_at, author: r.full_name.split(' ')[0], listingTitle: r.listing_title })), total: total.rows[0].n };
}

module.exports = { create, listForBusiness, recalcBusinessRating };
