'use strict';
/**
 * Promotions foundation. No payments: admins create promotions (price is recorded for bookkeeping only).
 * Placements are disabled by default (promotion_settings.is_enabled) until the business model is finalised.
 * Fair rotation: eligible promotions are ordered by an hourly-changing hash so equal advertisers take turns.
 */
const db = require('../config/db');
const { badRequest, conflict, notFound } = require('../utils/http');
const { PUBLIC_WHERE, CARD_SELECT, CARD_FROM, shapeCard } = require('./listingService');
const { BUSINESS_COLS, shape } = require('./businessService');

const ACTIVE = `p.status = 'ACTIVE' AND p.starts_at <= now() AND p.ends_at > now()`;
const ROTATE = `md5(p.id::text || to_char(date_trunc('hour', now()), 'YYYYMMDDHH24'))`;
async function label(placement) { return (await db.query('SELECT label FROM promotion_settings WHERE placement = $1', [placement])).rows[0]?.label || 'Promoted'; }

async function promotedBusinessesForHome(limit = 3) {
  const { rows } = await db.query(
    `SELECT ${BUSINESS_COLS}, c.name AS category_name, p.id AS promotion_id FROM promotions p JOIN promotion_settings s ON s.placement = p.placement AND s.is_enabled
       JOIN businesses b ON b.id = p.business_id JOIN categories c ON c.id = b.category_id
      WHERE p.placement = 'HOME_FEATURED_BUSINESS' AND ${ACTIVE} AND b.deleted_at IS NULL AND b.verification_status <> 'SUSPENDED' ORDER BY ${ROTATE} LIMIT ${limit}`);
  const l = await label('HOME_FEATURED_BUSINESS');
  return rows.map((b) => shape(b, { promoted: true, promotedLabel: l, promotionId: b.promotion_id }));
}
async function promotedListingsForHome(limit = 4) {
  const { rows } = await db.query(
    `SELECT ${CARD_SELECT}, p.id AS promotion_id ${CARD_FROM} JOIN promotions p ON p.listing_id = l.id JOIN promotion_settings s ON s.placement = p.placement AND s.is_enabled
      WHERE p.placement = 'HOME_PROMOTED_LISTING' AND ${ACTIVE} AND ${PUBLIC_WHERE} ORDER BY ${ROTATE} LIMIT ${limit}`);
  const lb = await label('HOME_PROMOTED_LISTING');
  return rows.map((r) => ({ ...shapeCard(r), promoted: true, promotedLabel: lb, promotionId: r.promotion_id }));
}
/** At most 2 promoted listings, only when they match the user's active filters/query, always labelled. */
async function promotedListingsForSearch(filters, q, limit = 2) {
  const vals = []; const where = [`p.placement IN ('SEARCH_BOOST','CATEGORY_TOP')`, ACTIVE, PUBLIC_WHERE];
  const add = (v) => { vals.push(v); return `$${vals.length}`; };
  if (filters.categoryId) where.push(`l.category_id = ${add(filters.categoryId)}`); else where.push(`p.placement = 'SEARCH_BOOST'`);
  if (filters.subcategoryId) where.push(`l.subcategory_id = ${add(filters.subcategoryId)}`);
  if (filters.type) where.push(`l.listing_type = ${add(filters.type)}`);
  if (filters.universityId) where.push(`EXISTS (SELECT 1 FROM business_universities bu WHERE bu.business_id = l.business_id AND bu.university_id = ${add(filters.universityId)})`);
  if (q) { const like = add(`%${q.replace(/[\\%_]/g, (m) => '\\' + m)}%`); where.push(`(l.title ILIKE ${like} OR l.description ILIKE ${like} OR b.name ILIKE ${like} OR c.name ILIKE ${like})`); }
  const { rows } = await db.query(
    `SELECT ${CARD_SELECT}, p.id AS promotion_id ${CARD_FROM} JOIN promotions p ON p.listing_id = l.id JOIN promotion_settings s ON s.placement = p.placement AND s.is_enabled
      WHERE ${where.join(' AND ')} ORDER BY ${ROTATE} LIMIT ${limit}`, vals);
  const lb = await label('SEARCH_BOOST');
  return rows.map((r) => ({ ...shapeCard(r), promoted: true, promotedLabel: lb, promotionId: r.promotion_id }));
}

async function recordEvent(promotionId, type) {
  const r = await db.query('SELECT 1 FROM promotions WHERE id = $1', [promotionId]);
  if (!r.rowCount) throw notFound('Promotion not found');
  await db.query('INSERT INTO promotion_events (promotion_id, event_type) VALUES ($1,$2)', [promotionId, type]);
}

// --- admin ---------------------------------------------------------------------------------------------------------
const getSettings = async () => (await db.query('SELECT placement, label, is_enabled, price_per_day, max_active, min_days, max_days FROM promotion_settings ORDER BY placement')).rows
  .map((s) => ({ placement: s.placement, label: s.label, isEnabled: s.is_enabled, pricePerDay: Number(s.price_per_day), maxActive: s.max_active, minDays: s.min_days, maxDays: s.max_days }));
async function updateSettings(placement, input) {
  const map = { label: 'label', isEnabled: 'is_enabled', pricePerDay: 'price_per_day', maxActive: 'max_active', minDays: 'min_days', maxDays: 'max_days' };
  const sets = []; const vals = [];
  for (const [k, col] of Object.entries(map)) if (input[k] !== undefined) { vals.push(input[k]); sets.push(`${col} = $${vals.length}`); }
  if (!sets.length) throw badRequest('Nothing to update');
  vals.push(placement);
  const r = await db.query(`UPDATE promotion_settings SET ${sets.join(', ')}, updated_at = now() WHERE placement = $${vals.length} RETURNING placement`, vals);
  if (!r.rowCount) throw notFound('Placement not found');
}
async function createPromotion(admin, input) {
  const { rows } = await db.query('SELECT * FROM promotion_settings WHERE placement = $1', [input.placement]);
  const s = rows[0];
  if (!s) throw badRequest('Unknown placement');
  if (!s.is_enabled) throw conflict('This placement is switched off. Enable it in promotion settings first.');
  const start = new Date(input.startsAt); const end = new Date(input.endsAt);
  const days = Math.ceil((end - start) / 86400000);
  if (!(end > start) || days < s.min_days || days > s.max_days) throw badRequest(`Duration must be between ${s.min_days} and ${s.max_days} days`);
  const b = await db.query(`SELECT 1 FROM businesses WHERE id = $1 AND deleted_at IS NULL`, [input.businessId]);
  if (!b.rowCount) throw notFound('Business not found');
  if (input.listingId) {
    const l = await db.query('SELECT 1 FROM listings WHERE id = $1 AND business_id = $2 AND deleted_at IS NULL', [input.listingId, input.businessId]);
    if (!l.rowCount) throw badRequest('That listing does not belong to the chosen business');
  } else if (input.placement !== 'HOME_FEATURED_BUSINESS') throw badRequest('This placement needs a listing');
  return db.tx(async (c) => {
    const overlap = await c.query(`SELECT count(*)::int AS n FROM promotions WHERE placement = $1 AND status = 'ACTIVE' AND starts_at < $3 AND ends_at > $2`, [input.placement, start, end]);
    if (overlap.rows[0].n >= s.max_active) throw conflict(`This placement already has its maximum of ${s.max_active} active promotions for those dates`);
    const r = await c.query(`INSERT INTO promotions (business_id, listing_id, placement, starts_at, ends_at, price_kes, note, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [input.businessId, input.listingId || null, input.placement, start, end, Number(s.price_per_day) * days, input.note || null, admin.id]);
    return r.rows[0].id;
  });
}
async function listPromotions({ pageSize, offset }) {
  const { rows } = await db.query(
    `SELECT p.id, p.placement, p.status, p.starts_at, p.ends_at, p.price_kes, p.note, b.name AS business_name, l.title AS listing_title,
            (SELECT count(*)::int FROM promotion_events e WHERE e.promotion_id = p.id AND e.event_type = 'CLICK') AS clicks
       FROM promotions p JOIN businesses b ON b.id = p.business_id LEFT JOIN listings l ON l.id = p.listing_id ORDER BY p.created_at DESC LIMIT $1 OFFSET $2`, [pageSize, offset]);
  return rows.map((r) => ({ id: r.id, placement: r.placement, status: r.status, startsAt: r.starts_at, endsAt: r.ends_at, priceKes: Number(r.price_kes), note: r.note, businessName: r.business_name, listingTitle: r.listing_title, clicks: r.clicks }));
}
async function setPromotionStatus(id, status) {
  const r = await db.query('UPDATE promotions SET status = $1 WHERE id = $2 RETURNING id', [status, id]);
  if (!r.rowCount) throw notFound('Promotion not found');
}

module.exports = { promotedBusinessesForHome, promotedListingsForHome, promotedListingsForSearch, recordEvent, getSettings, updateSettings, createPromotion, listPromotions, setPromotionStatus };
