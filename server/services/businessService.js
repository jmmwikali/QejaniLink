'use strict';
const db = require('../config/db');
const { ApiError, notFound, forbidden, badRequest, conflict } = require('../utils/http');
const { slugify, randomSuffix, whatsappLink, telLink } = require('../utils/strings');
const { assertCategory } = require('./catalogService');
const storage = require('./storage');
const { notifyAdmins } = require('./notificationService');

const BUSINESS_COLS = `b.id, b.name, b.slug, b.description, b.category_id, b.subcategory_id, b.location_text, b.phone, b.whatsapp,
  b.profile_image_url, b.cover_image_url, b.verification_status, b.verification_note, b.is_featured, b.rating_avg, b.rating_count, b.created_at`;

function shape(b, extra = {}) {
  return {
    id: b.id, name: b.name, slug: b.slug, description: b.description, categoryId: b.category_id, subcategoryId: b.subcategory_id,
    categoryName: b.category_name, subcategoryName: b.subcategory_name,
    locationText: b.location_text, phone: b.phone, whatsapp: b.whatsapp,
    whatsappUrl: whatsappLink(b.whatsapp || b.phone, `Hi ${b.name}, I found you on QejaniLink.`), phoneUrl: telLink(b.phone || b.whatsapp),
    profileImageUrl: b.profile_image_url, coverImageUrl: b.cover_image_url,
    verificationStatus: b.verification_status, isFeatured: b.is_featured,
    ratingAvg: Number(b.rating_avg), ratingCount: b.rating_count, createdAt: b.created_at, ...extra,
  };
}

async function uniqueSlug(client, name) {
  const base = slugify(name);
  for (let i = 0; i < 5; i++) {
    const slug = i === 0 ? base : `${base}-${randomSuffix(4)}`;
    const r = await client.query('SELECT 1 FROM businesses WHERE slug = $1', [slug]);
    if (!r.rowCount) return slug;
  }
  return `${base}-${randomSuffix(8)}`;
}
async function assertUniversities(client, ids) {
  const r = await client.query('SELECT id FROM universities WHERE id = ANY($1::uuid[]) AND is_active', [ids]);
  if (r.rowCount !== new Set(ids).size) throw badRequest('One or more selected universities are not available');
}
function assertImages(...urls) {
  for (const u of urls) if (u && !storage.isOwnUrl(u)) throw badRequest('Upload images through QejaniLink first');
}

/** Returns the membership row or throws 404/403. Hides existence of businesses the user is not part of. */
async function assertMember(user, businessId, { ownerOnly = false, allowSuspended = true } = {}) {
  const { rows } = await db.query(
    `SELECT m.member_role, b.verification_status, b.deleted_at FROM business_members m JOIN businesses b ON b.id = m.business_id WHERE m.business_id = $1 AND m.user_id = $2`,
    [businessId, user.id]);
  const m = rows[0];
  if (!m || m.deleted_at) throw notFound('Business not found');
  if (ownerOnly && m.member_role !== 'OWNER') throw forbidden('Only the business owner can do that');
  if (!allowSuspended && m.verification_status === 'SUSPENDED') throw forbidden('This business is suspended. Contact support to restore access.');
  return m;
}

async function create(user, input) {
  assertImages(input.profileImageUrl, input.coverImageUrl);
  return db.tx(async (c) => {
    await assertCategory(c, input.categoryId, input.subcategoryId);
    await assertUniversities(c, input.universityIds);
    const slug = await uniqueSlug(c, input.name);
    const { rows } = await c.query(
      `INSERT INTO businesses (name, slug, description, category_id, subcategory_id, location_text, phone, whatsapp, profile_image_url, cover_image_url, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [input.name, slug, input.description || '', input.categoryId, input.subcategoryId || null, input.locationText, input.phone, input.whatsapp, input.profileImageUrl || null, input.coverImageUrl || null, user.id]);
    const id = rows[0].id;
    await c.query(`INSERT INTO business_members (business_id, user_id, member_role) VALUES ($1,$2,'OWNER')`, [id, user.id]);
    for (const uid of new Set(input.universityIds)) await c.query('INSERT INTO business_universities (business_id, university_id) VALUES ($1,$2)', [id, uid]);
    // Default weekly hours Mon-Sat 08:00-18:00 so appointment listings work immediately; owners can change them.
    for (let d = 0; d < 7; d++) {
      await c.query(`INSERT INTO business_hours (business_id, weekday, is_closed, opens_at, closes_at) VALUES ($1,$2,$3,$4,$5)`,
        [id, d, d === 0, d === 0 ? null : '08:00', d === 0 ? null : '18:00']);
    }
    if (user.role === 'CUSTOMER') await c.query(`UPDATE users SET role = 'BUSINESS_OWNER', updated_at = now() WHERE id = $1`, [user.id]);
    return id;
  }).then((id) => getOwned(user, id));
}

async function loadFull(businessId) {
  const [b, unis, hours, off] = await Promise.all([
    db.query(`SELECT ${BUSINESS_COLS}, c.name AS category_name, s.name AS subcategory_name
                FROM businesses b JOIN categories c ON c.id = b.category_id LEFT JOIN subcategories s ON s.id = b.subcategory_id WHERE b.id = $1 AND b.deleted_at IS NULL`, [businessId]),
    db.query('SELECT u.id, u.name, u.short_name FROM business_universities bu JOIN universities u ON u.id = bu.university_id WHERE bu.business_id = $1 ORDER BY u.name', [businessId]),
    db.query('SELECT weekday, is_closed, opens_at, closes_at, break_start, break_end FROM business_hours WHERE business_id = $1 ORDER BY weekday', [businessId]),
    db.query(`SELECT off_date, reason FROM business_time_off WHERE business_id = $1 AND off_date >= (now() at time zone 'utc' + interval '3 hours')::date ORDER BY off_date`, [businessId]),
  ]);
  if (!b.rows[0]) throw notFound('Business not found');
  const hhmm = (t) => (t ? String(t).slice(0, 5) : null);
  return shape(b.rows[0], {
    universities: unis.rows.map((u) => ({ id: u.id, name: u.name, shortName: u.short_name })),
    hours: hours.rows.map((h) => ({ weekday: h.weekday, isClosed: h.is_closed, opensAt: hhmm(h.opens_at), closesAt: hhmm(h.closes_at), breakStart: hhmm(h.break_start), breakEnd: hhmm(h.break_end) })),
    timeOff: off.rows.map((o) => ({ date: o.off_date, reason: o.reason })),
  });
}

async function getOwned(user, businessId) {
  await assertMember(user, businessId);
  return loadFull(businessId);
}

/** Public profile. Suspended / deleted businesses are hidden from everyone but their members and admins. */
async function getPublic(idOrSlug, viewer) {
  const isUuid = /^[0-9a-f-]{36}$/i.test(idOrSlug);
  const { rows } = await db.query(`SELECT id, verification_status FROM businesses WHERE deleted_at IS NULL AND ${isUuid ? 'id = $1' : 'slug = $1'}`, [idOrSlug]);
  const row = rows[0];
  if (!row) throw notFound('Business not found');
  if (row.verification_status === 'SUSPENDED') {
    const member = viewer ? (await db.query('SELECT 1 FROM business_members WHERE business_id = $1 AND user_id = $2', [row.id, viewer.id])).rowCount : 0;
    if (!member && !(viewer && viewer.role === 'ADMIN')) throw notFound('Business not found');
  }
  const business = await loadFull(row.id);
  let saved = false;
  if (viewer) saved = (await db.query('SELECT 1 FROM saved_businesses WHERE user_id = $1 AND business_id = $2', [viewer.id, row.id])).rowCount > 0;
  return { ...business, saved };
}

async function listMine(user) {
  const { rows } = await db.query(
    `SELECT ${BUSINESS_COLS}, m.member_role FROM business_members m JOIN businesses b ON b.id = m.business_id
      WHERE m.user_id = $1 AND b.deleted_at IS NULL ORDER BY b.created_at`, [user.id]);
  return rows.map((b) => shape(b, { memberRole: b.member_role }));
}

async function update(user, businessId, input) {
  await assertMember(user, businessId);
  assertImages(input.profileImageUrl, input.coverImageUrl);
  await db.tx(async (c) => {
    if (input.categoryId) await assertCategory(c, input.categoryId, input.subcategoryId);
    if (input.universityIds) {
      await assertUniversities(c, input.universityIds);
      await c.query('DELETE FROM business_universities WHERE business_id = $1', [businessId]);
      for (const uid of new Set(input.universityIds)) await c.query('INSERT INTO business_universities (business_id, university_id) VALUES ($1,$2)', [businessId, uid]);
    }
    const map = { name: 'name', description: 'description', categoryId: 'category_id', subcategoryId: 'subcategory_id', locationText: 'location_text', phone: 'phone', whatsapp: 'whatsapp', profileImageUrl: 'profile_image_url', coverImageUrl: 'cover_image_url' };
    const sets = []; const vals = [];
    for (const [k, col] of Object.entries(map)) if (input[k] !== undefined) { vals.push(input[k]); sets.push(`${col} = $${vals.length}`); }
    if (input.categoryId && input.subcategoryId === undefined) sets.push('subcategory_id = NULL');
    if (sets.length) { vals.push(businessId); await c.query(`UPDATE businesses SET ${sets.join(', ')}, updated_at = now() WHERE id = $${vals.length}`, vals); }
  });
  return loadFull(businessId);
}

async function setHours(user, businessId, { hours, timeOff }) {
  await assertMember(user, businessId);
  const seen = new Set();
  for (const h of hours) {
    if (seen.has(h.weekday)) throw badRequest('Each weekday can only appear once');
    seen.add(h.weekday);
    if (!h.isClosed) {
      if (!h.opensAt || !h.closesAt || h.closesAt <= h.opensAt) throw badRequest('Closing time must be after opening time');
      if ((h.breakStart || h.breakEnd) && (!h.breakStart || !h.breakEnd || h.breakEnd <= h.breakStart || h.breakStart < h.opensAt || h.breakEnd > h.closesAt)) throw badRequest('Break must sit inside opening hours');
    }
  }
  await db.tx(async (c) => {
    for (const h of hours) {
      await c.query(
        `INSERT INTO business_hours (business_id, weekday, is_closed, opens_at, closes_at, break_start, break_end) VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (business_id, weekday) DO UPDATE SET is_closed = EXCLUDED.is_closed, opens_at = EXCLUDED.opens_at, closes_at = EXCLUDED.closes_at, break_start = EXCLUDED.break_start, break_end = EXCLUDED.break_end`,
        [businessId, h.weekday, h.isClosed, h.isClosed ? null : h.opensAt, h.isClosed ? null : h.closesAt, h.isClosed ? null : (h.breakStart || null), h.isClosed ? null : (h.breakEnd || null)]);
    }
    await c.query('DELETE FROM business_time_off WHERE business_id = $1', [businessId]);
    for (const t of timeOff) await c.query('INSERT INTO business_time_off (business_id, off_date, reason) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [businessId, t.date, t.reason]);
  });
  return loadFull(businessId);
}

async function requestVerification(user, businessId) {
  await assertMember(user, businessId, { ownerOnly: true });
  const { rows } = await db.query('SELECT name, verification_status FROM businesses WHERE id = $1', [businessId]);
  const b = rows[0];
  if (!['UNVERIFIED', 'REJECTED'].includes(b.verification_status)) throw conflict(`Verification cannot be requested while the status is ${b.verification_status}`);
  await db.tx(async (c) => {
    await c.query(`UPDATE businesses SET verification_status = 'PENDING', updated_at = now() WHERE id = $1`, [businessId]);
    await notifyAdmins(c, { type: 'VERIFICATION_REQUESTED', title: 'Verification requested', body: `${b.name} asked to be verified.`, link: '/admin/businesses?status=PENDING' });
  });
  return loadFull(businessId);
}

/** Overview numbers + which interaction methods the dashboard should expose. */
async function dashboard(user, businessId) {
  await assertMember(user, businessId);
  const [listings, methods, counts, recent] = await Promise.all([
    db.query(`SELECT count(*)::int AS total, count(*) FILTER (WHERE is_active AND moderation_status = 'APPROVED')::int AS active FROM listings WHERE business_id = $1 AND deleted_at IS NULL`, [businessId]),
    db.query(`SELECT interaction_method AS m FROM listings WHERE business_id = $1 AND deleted_at IS NULL AND is_active
              UNION SELECT type FROM interactions WHERE business_id = $1`, [businessId]),
    db.query(`SELECT type, status, count(*)::int AS n FROM interactions WHERE business_id = $1 GROUP BY type, status`, [businessId]),
    db.query(`SELECT id, type, status, listing_title, updated_at FROM interactions WHERE business_id = $1 ORDER BY updated_at DESC LIMIT 8`, [businessId]),
  ]);
  const by = (pred) => counts.rows.filter(pred).reduce((s, r) => s + r.n, 0);
  return {
    totalListings: listings.rows[0].total, activeListings: listings.rows[0].active,
    methods: methods.rows.map((r) => r.m),
    incoming: by(() => true), pending: by((r) => r.status === 'PENDING_RESPONSE'), completed: by((r) => r.status === 'COMPLETED'),
    countsByType: counts.rows.map((r) => ({ type: r.type, status: r.status, count: r.n })),
    recent: recent.rows.map((r) => ({ id: r.id, type: r.type, status: r.status, listingTitle: r.listing_title, updatedAt: r.updated_at })),
  };
}

module.exports = { create, getOwned, getPublic, listMine, update, setHours, requestVerification, dashboard, assertMember, loadFull, shape, BUSINESS_COLS };
