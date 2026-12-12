'use strict';
const db = require('../config/db');
const { notFound } = require('../utils/http');
const { PUBLIC_WHERE, CARD_SELECT, CARD_FROM, shapeCard } = require('./listingService');
const { BUSINESS_COLS, shape } = require('./businessService');

async function setBusiness(userId, businessId, saved) {
  if (saved) {
    const b = await db.query(`SELECT 1 FROM businesses WHERE id = $1 AND deleted_at IS NULL AND verification_status <> 'SUSPENDED'`, [businessId]);
    if (!b.rowCount) throw notFound('Business not found');
    await db.query('INSERT INTO saved_businesses (user_id, business_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [userId, businessId]);
  } else await db.query('DELETE FROM saved_businesses WHERE user_id = $1 AND business_id = $2', [userId, businessId]);
}
async function setListing(userId, listingId, saved) {
  if (saved) {
    const l = await db.query(`SELECT 1 FROM listings l JOIN businesses b ON b.id = l.business_id WHERE l.id = $1 AND ${PUBLIC_WHERE}`, [listingId]);
    if (!l.rowCount) throw notFound('Listing not found');
    await db.query('INSERT INTO saved_listings (user_id, listing_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [userId, listingId]);
  } else await db.query('DELETE FROM saved_listings WHERE user_id = $1 AND listing_id = $2', [userId, listingId]);
}
async function list(userId) {
  const [bs, ls] = await Promise.all([
    db.query(`SELECT ${BUSINESS_COLS}, c.name AS category_name FROM saved_businesses s JOIN businesses b ON b.id = s.business_id JOIN categories c ON c.id = b.category_id
               WHERE s.user_id = $1 AND b.deleted_at IS NULL AND b.verification_status <> 'SUSPENDED' ORDER BY s.created_at DESC LIMIT 100`, [userId]),
    db.query(`SELECT ${CARD_SELECT} ${CARD_FROM} JOIN saved_listings s ON s.listing_id = l.id WHERE s.user_id = $1 AND ${PUBLIC_WHERE} ORDER BY s.created_at DESC LIMIT 100`, [userId]),
  ]);
  return { businesses: bs.rows.map((b) => shape(b)), listings: ls.rows.map(shapeCard) };
}
module.exports = { setBusiness, setListing, list };
