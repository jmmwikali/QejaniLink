'use strict';
/** Administrative operations. Every mutating function writes an admin_audit_logs row; ctx = { user, ip } (the request). */
const db = require('../config/db');
const { notFound, forbidden, badRequest, conflict } = require('../utils/http');
const { slugify, escapeLike, randomSuffix } = require('../utils/strings');
const { audit } = require('../utils/audit');
const { notify, notifyBusiness } = require('./notificationService');
const { recalcBusinessRating } = require('./reviewService');

async function stats() {
  const q = async (sql) => (await db.query(sql)).rows[0].n;
  const [users, businesses, verified, activeListings, pending, interactions, openReports, stale] = await Promise.all([
    q('SELECT count(*)::int AS n FROM users'), q('SELECT count(*)::int AS n FROM businesses WHERE deleted_at IS NULL'),
    q(`SELECT count(*)::int AS n FROM businesses WHERE verification_status = 'VERIFIED' AND deleted_at IS NULL`),
    q(`SELECT count(*)::int AS n FROM listings WHERE is_active AND moderation_status = 'APPROVED' AND deleted_at IS NULL`),
    q(`SELECT count(*)::int AS n FROM businesses WHERE verification_status = 'PENDING' AND deleted_at IS NULL`),
    q('SELECT count(*)::int AS n FROM interactions'), q(`SELECT count(*)::int AS n FROM reports WHERE status IN ('OPEN','INVESTIGATING')`),
    q(`SELECT count(*)::int AS n FROM interactions WHERE (status = 'PENDING_RESPONSE' AND updated_at < now() - interval '24 hours') OR (status IN ('ACCEPTED','READY_FOR_PICKUP','DISPATCHED','ACCEPTED_ARRANGEMENTS_PENDING','CONFIRMED') AND updated_at < now() - interval '3 days')`),
  ]);
  const recent = await db.query(`SELECT action, target_type, created_at FROM admin_audit_logs ORDER BY created_at DESC LIMIT 8`);
  const byType = await db.query('SELECT type, count(*)::int AS n FROM interactions GROUP BY type');
  return { users, businesses, verifiedBusinesses: verified, activeListings, pendingVerifications: pending, interactions, openReports, staleInteractions: stale,
    interactionsByType: byType.rows, recentActivity: recent.rows.map((r) => ({ action: r.action, targetType: r.target_type, createdAt: r.created_at })) };
}

// --- users ---------------------------------------------------------------------------------------------------------
async function listUsers({ q, role, status }, { pageSize, offset }) {
  const vals = []; const where = ['true'];
  if (q) { vals.push(`%${escapeLike(q)}%`); where.push(`(full_name ILIKE $${vals.length} OR email ILIKE $${vals.length})`); }
  if (role) { vals.push(role); where.push(`role = $${vals.length}`); }
  if (status) { vals.push(status); where.push(`status = $${vals.length}`); }
  const w = where.join(' AND ');
  const [rows, total] = await Promise.all([
    db.query(`SELECT id, email, full_name, phone, role, status, created_at, last_login_at FROM users WHERE ${w} ORDER BY created_at DESC LIMIT ${pageSize} OFFSET ${offset}`, vals),
    db.query(`SELECT count(*)::int AS n FROM users WHERE ${w}`, vals),
  ]);
  return { items: rows.rows.map((u) => ({ id: u.id, email: u.email, fullName: u.full_name, phone: u.phone, role: u.role, status: u.status, createdAt: u.created_at, lastLoginAt: u.last_login_at })), total: total.rows[0].n };
}
async function getUser(id) {
  const u = await db.query('SELECT id, email, full_name, phone, role, status, admin_permissions, created_at, last_login_at FROM users WHERE id = $1', [id]);
  if (!u.rows[0]) throw notFound('User not found');
  const [biz, inter, rep] = await Promise.all([
    db.query('SELECT b.id, b.name, b.verification_status FROM business_members m JOIN businesses b ON b.id = m.business_id WHERE m.user_id = $1', [id]),
    db.query('SELECT id, type, status, listing_title, created_at FROM interactions WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 10', [id]),
    db.query(`SELECT id, reason, status, created_at FROM reports WHERE reporter_id = $1 OR (target_type = 'USER' AND target_id = $1) ORDER BY created_at DESC LIMIT 10`, [id]),
  ]);
  const x = u.rows[0];
  return { id: x.id, email: x.email, fullName: x.full_name, phone: x.phone, role: x.role, status: x.status, createdAt: x.created_at, lastLoginAt: x.last_login_at,
    businesses: biz.rows, recentInteractions: inter.rows, reports: rep.rows };
}
async function setUserStatus(ctx, id, status, reason) {
  if (id === ctx.user.id) throw forbidden('You cannot change your own account status');
  const t = await db.query('SELECT role, status FROM users WHERE id = $1', [id]);
  if (!t.rows[0]) throw notFound('User not found');
  if (t.rows[0].role === 'ADMIN' && !ctx.user.admin_permissions.includes('*')) throw forbidden('Only a super admin can change another admin');
  await db.tx(async (c) => {
    // Bumping token_version revokes the user's sessions immediately.
    await c.query('UPDATE users SET status = $1, token_version = token_version + 1, updated_at = now() WHERE id = $2', [status, id]);
    await audit(ctx, status === 'SUSPENDED' ? 'USER_SUSPENDED' : 'USER_REACTIVATED', 'USER', id, { reason }, c);
  });
}

// --- businesses ----------------------------------------------------------------------------------------------------
async function listBusinesses({ q, status }, { pageSize, offset }) {
  const vals = []; const where = ['b.deleted_at IS NULL'];
  if (q) { vals.push(`%${escapeLike(q)}%`); where.push(`b.name ILIKE $${vals.length}`); }
  if (status) { vals.push(status); where.push(`b.verification_status = $${vals.length}`); }
  const w = where.join(' AND ');
  const [rows, total] = await Promise.all([
    db.query(`SELECT b.id, b.name, b.slug, b.verification_status, b.verification_note, b.is_featured, b.rating_avg, b.created_at, c.name AS category_name,
                     (SELECT count(*)::int FROM listings l WHERE l.business_id = b.id AND l.deleted_at IS NULL) AS listings,
                     (SELECT u.full_name FROM business_members m JOIN users u ON u.id = m.user_id WHERE m.business_id = b.id AND m.member_role = 'OWNER' LIMIT 1) AS owner_name
                FROM businesses b JOIN categories c ON c.id = b.category_id WHERE ${w} ORDER BY (b.verification_status = 'PENDING') DESC, b.created_at DESC LIMIT ${pageSize} OFFSET ${offset}`, vals),
    db.query(`SELECT count(*)::int AS n FROM businesses b WHERE ${w}`, vals),
  ]);
  return { items: rows.rows.map((b) => ({ id: b.id, name: b.name, slug: b.slug, verificationStatus: b.verification_status, verificationNote: b.verification_note, isFeatured: b.is_featured, ratingAvg: Number(b.rating_avg), createdAt: b.created_at, categoryName: b.category_name, listings: b.listings, ownerName: b.owner_name })), total: total.rows[0].n };
}
async function decideVerification(ctx, id, decision, note) {
  const { rows } = await db.query('SELECT name, verification_status, status_before_suspension FROM businesses WHERE id = $1 AND deleted_at IS NULL', [id]);
  const b = rows[0];
  if (!b) throw notFound('Business not found');
  let next; let before = null;
  if (decision === 'VERIFY') { if (b.verification_status === 'SUSPENDED') throw conflict('Reactivate the business before verifying it'); next = 'VERIFIED'; }
  else if (decision === 'REJECT') { if (b.verification_status === 'SUSPENDED') throw conflict('Reactivate the business first'); if (!note) throw badRequest('Give the owner a reason for the rejection'); next = 'REJECTED'; }
  else if (decision === 'SUSPEND') { if (b.verification_status === 'SUSPENDED') throw conflict('Already suspended'); if (!note) throw badRequest('Record the reason for suspending'); next = 'SUSPENDED'; before = b.verification_status; }
  else if (decision === 'REACTIVATE') { if (b.verification_status !== 'SUSPENDED') throw conflict('This business is not suspended'); next = b.status_before_suspension || 'UNVERIFIED'; }
  else throw badRequest('Unknown decision');
  await db.tx(async (c) => {
    await c.query('UPDATE businesses SET verification_status = $1, verification_note = $2, status_before_suspension = $3, updated_at = now() WHERE id = $4', [next, note || null, before, id]);
    await audit(ctx, `BUSINESS_${decision}`, 'BUSINESS', id, { note, from: b.verification_status, to: next }, c);
    const msg = { VERIFY: ['Business verified', `${b.name} is now verified.`], REJECT: ['Verification not approved', `${b.name}: ${note}`], SUSPEND: ['Business suspended', `${b.name} was suspended: ${note}`], REACTIVATE: ['Business reactivated', `${b.name} is active again.`] }[decision];
    await notifyBusiness(c, id, { type: 'VERIFICATION_DECISION', title: msg[0], body: msg[1], link: '/dashboard/settings' });
  });
}
async function setFeatured(ctx, id, featured) {
  const r = await db.query('UPDATE businesses SET is_featured = $1 WHERE id = $2 AND deleted_at IS NULL RETURNING id', [featured, id]);
  if (!r.rowCount) throw notFound('Business not found');
  await audit(ctx, featured ? 'BUSINESS_FEATURED' : 'BUSINESS_UNFEATURED', 'BUSINESS', id);
}

// --- listings ------------------------------------------------------------------------------------------------------
async function listListings({ q, moderation }, { pageSize, offset }) {
  const vals = []; const where = ['l.deleted_at IS NULL'];
  if (q) { vals.push(`%${escapeLike(q)}%`); where.push(`(l.title ILIKE $${vals.length} OR b.name ILIKE $${vals.length})`); }
  if (moderation) { vals.push(moderation); where.push(`l.moderation_status = $${vals.length}`); }
  const w = where.join(' AND ');
  const [rows, total] = await Promise.all([
    db.query(`SELECT l.id, l.title, l.listing_type, l.interaction_method, l.is_active, l.moderation_status, l.moderation_note, l.created_at, b.name AS business_name FROM listings l JOIN businesses b ON b.id = l.business_id WHERE ${w} ORDER BY l.created_at DESC LIMIT ${pageSize} OFFSET ${offset}`, vals),
    db.query(`SELECT count(*)::int AS n FROM listings l JOIN businesses b ON b.id = l.business_id WHERE ${w}`, vals),
  ]);
  return { items: rows.rows.map((l) => ({ id: l.id, title: l.title, listingType: l.listing_type, interactionMethod: l.interaction_method, isActive: l.is_active, moderationStatus: l.moderation_status, moderationNote: l.moderation_note, businessName: l.business_name, createdAt: l.created_at })), total: total.rows[0].n };
}
async function moderateListing(ctx, id, decision, note) {
  const { rows } = await db.query('SELECT l.title, l.business_id FROM listings l WHERE l.id = $1 AND l.deleted_at IS NULL', [id]);
  const l = rows[0];
  if (!l) throw notFound('Listing not found');
  if (decision === 'REMOVE' && !note) throw badRequest('Record the reason for removing this listing');
  await db.tx(async (c) => {
    if (decision === 'REMOVE') await c.query(`UPDATE listings SET moderation_status = 'REMOVED', is_active = false, moderation_note = $1, updated_at = now() WHERE id = $2`, [note, id]);
    else await c.query(`UPDATE listings SET moderation_status = 'APPROVED', is_active = true, moderation_note = NULL, updated_at = now() WHERE id = $1`, [id]);
    await audit(ctx, decision === 'REMOVE' ? 'LISTING_REMOVED' : 'LISTING_RESTORED', 'LISTING', id, { note }, c);
    await notifyBusiness(c, l.business_id, { type: 'LISTING_MODERATION', title: decision === 'REMOVE' ? 'A listing was removed' : 'A listing was restored', body: decision === 'REMOVE' ? `${l.title}: ${note}` : l.title, link: '/dashboard/listings' });
  });
}

// --- categories / subcategories / universities --------------------------------------------------------------------
async function uniqueSlug(table, name, scopeSql = '', scopeVals = []) {
  const base = slugify(name);
  for (let i = 0; i < 4; i++) {
    const s = i === 0 ? base : `${base}-${randomSuffix(3)}`;
    if (!(await db.query(`SELECT 1 FROM ${table} WHERE slug = $${scopeVals.length + 1} ${scopeSql}`, [...scopeVals, s])).rowCount) return s;
  }
  return `${base}-${randomSuffix(8)}`;
}
async function createCategory(ctx, { name, description, kind, isFeatured }) {
  const slug = await uniqueSlug('categories', name);
  const max = (await db.query('SELECT COALESCE(max(sort_order), 0)::int + 1 AS n FROM categories')).rows[0].n;
  const r = await db.query('INSERT INTO categories (name, slug, description, kind, sort_order, is_featured) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', [name, slug, description || null, kind || 'BOTH', max, !!isFeatured]);
  await audit(ctx, 'CATEGORY_CREATED', 'CATEGORY', r.rows[0].id, { name });
  return r.rows[0].id;
}
async function updateCategory(ctx, id, input) {
  const map = { name: 'name', description: 'description', kind: 'kind', isActive: 'is_active', isFeatured: 'is_featured' };
  const sets = []; const vals = [];
  for (const [k, col] of Object.entries(map)) if (input[k] !== undefined) { vals.push(input[k]); sets.push(`${col} = $${vals.length}`); }
  if (!sets.length) throw badRequest('Nothing to update');
  vals.push(id);
  const r = await db.query(`UPDATE categories SET ${sets.join(', ')}, updated_at = now() WHERE id = $${vals.length} RETURNING id`, vals);
  if (!r.rowCount) throw notFound('Category not found');
  await audit(ctx, 'CATEGORY_UPDATED', 'CATEGORY', id, input);
}
async function deleteCategory(ctx, id) {
  const used = await db.query(`SELECT (SELECT count(*) FROM listings WHERE category_id = $1)::int AS l, (SELECT count(*) FROM businesses WHERE category_id = $1)::int AS b, (SELECT count(*) FROM subcategories WHERE category_id = $1)::int AS s`, [id]);
  const u = used.rows[0];
  if (u.l || u.b || u.s) throw conflict(`This category is still in use (${u.b} businesses, ${u.l} listings, ${u.s} subcategories). Deactivate it instead.`);
  const r = await db.query('DELETE FROM categories WHERE id = $1 RETURNING id', [id]);
  if (!r.rowCount) throw notFound('Category not found');
  await audit(ctx, 'CATEGORY_DELETED', 'CATEGORY', id);
}
async function reorderCategories(ctx, ids) {
  await db.tx(async (c) => { let i = 1; for (const id of ids) await c.query('UPDATE categories SET sort_order = $1 WHERE id = $2', [i++, id]); await audit(ctx, 'CATEGORIES_REORDERED', 'CATEGORY', null, { ids }, c); });
}
async function createSubcategory(ctx, categoryId, { name }) {
  if (!(await db.query('SELECT 1 FROM categories WHERE id = $1', [categoryId])).rowCount) throw notFound('Category not found');
  const slug = await uniqueSlug('subcategories', name, 'AND category_id = $1', [categoryId]);
  const max = (await db.query('SELECT COALESCE(max(sort_order), 0)::int + 1 AS n FROM subcategories WHERE category_id = $1', [categoryId])).rows[0].n;
  const r = await db.query('INSERT INTO subcategories (category_id, name, slug, sort_order) VALUES ($1,$2,$3,$4) RETURNING id', [categoryId, name, slug, max]);
  await audit(ctx, 'SUBCATEGORY_CREATED', 'SUBCATEGORY', r.rows[0].id, { name });
  return r.rows[0].id;
}
async function updateSubcategory(ctx, id, input) {
  const sets = []; const vals = [];
  if (input.name !== undefined) { vals.push(input.name); sets.push(`name = $${vals.length}`); }
  if (input.isActive !== undefined) { vals.push(input.isActive); sets.push(`is_active = $${vals.length}`); }
  if (!sets.length) throw badRequest('Nothing to update');
  vals.push(id);
  const r = await db.query(`UPDATE subcategories SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING id`, vals);
  if (!r.rowCount) throw notFound('Subcategory not found');
  await audit(ctx, 'SUBCATEGORY_UPDATED', 'SUBCATEGORY', id, input);
}
async function deleteSubcategory(ctx, id) {
  const used = await db.query('SELECT (SELECT count(*) FROM listings WHERE subcategory_id = $1)::int + (SELECT count(*) FROM businesses WHERE subcategory_id = $1)::int AS n', [id]);
  if (used.rows[0].n) throw conflict('This subcategory is still in use. Deactivate it instead.');
  const r = await db.query('DELETE FROM subcategories WHERE id = $1 RETURNING id', [id]);
  if (!r.rowCount) throw notFound('Subcategory not found');
  await audit(ctx, 'SUBCATEGORY_DELETED', 'SUBCATEGORY', id);
}
async function createUniversity(ctx, { name, shortName, city }) {
  const slug = await uniqueSlug('universities', name);
  const r = await db.query('INSERT INTO universities (name, slug, short_name, city) VALUES ($1,$2,$3,$4) RETURNING id', [name, slug, shortName || null, city || null]);
  await audit(ctx, 'UNIVERSITY_CREATED', 'UNIVERSITY', r.rows[0].id, { name });
  return r.rows[0].id;
}
async function updateUniversity(ctx, id, input) {
  const map = { name: 'name', shortName: 'short_name', city: 'city', isActive: 'is_active' };
  const sets = []; const vals = [];
  for (const [k, col] of Object.entries(map)) if (input[k] !== undefined) { vals.push(input[k]); sets.push(`${col} = $${vals.length}`); }
  if (!sets.length) throw badRequest('Nothing to update');
  vals.push(id);
  const r = await db.query(`UPDATE universities SET ${sets.join(', ')}, updated_at = now() WHERE id = $${vals.length} RETURNING id`, vals);
  if (!r.rowCount) throw notFound('University not found');
  await audit(ctx, 'UNIVERSITY_UPDATED', 'UNIVERSITY', id, input);
}

// --- reports & reviews ---------------------------------------------------------------------------------------------
async function listReports({ status }, { pageSize, offset }) {
  const vals = []; let w = 'true';
  if (status) { vals.push(status); w = 'r.status = $1'; }
  const [rows, total] = await Promise.all([
    db.query(`SELECT r.id, r.target_type, r.target_id, r.interaction_id, r.reason, r.details, r.status, r.resolution_note, r.created_at, u.full_name AS reporter_name, u.email AS reporter_email
                FROM reports r JOIN users u ON u.id = r.reporter_id WHERE ${w} ORDER BY (r.status IN ('OPEN','INVESTIGATING')) DESC, r.created_at DESC LIMIT ${pageSize} OFFSET ${offset}`, vals),
    db.query(`SELECT count(*)::int AS n FROM reports r WHERE ${w}`, vals),
  ]);
  return { items: rows.rows.map((r) => ({ id: r.id, targetType: r.target_type, targetId: r.target_id, interactionId: r.interaction_id, reason: r.reason, details: r.details, status: r.status, resolutionNote: r.resolution_note, createdAt: r.created_at, reporterName: r.reporter_name, reporterEmail: r.reporter_email })), total: total.rows[0].n };
}
async function resolveReport(ctx, id, { status, note }) {
  const { rows } = await db.query('SELECT reporter_id, reason FROM reports WHERE id = $1', [id]);
  if (!rows[0]) throw notFound('Report not found');
  if (['RESOLVED', 'DISMISSED'].includes(status) && !note) throw badRequest('Add a note explaining the outcome');
  await db.tx(async (c) => {
    await c.query('UPDATE reports SET status = $1, resolution_note = $2, resolved_by = $3, resolved_at = CASE WHEN $1 IN (\'RESOLVED\',\'DISMISSED\') THEN now() ELSE NULL END WHERE id = $4', [status, note || null, ctx.user.id, id]);
    await audit(ctx, 'REPORT_' + status, 'REPORT', id, { note }, c);
    await notify(c, { userId: rows[0].reporter_id, type: 'SUPPORT_RESPONSE', title: status === 'INVESTIGATING' ? 'We are looking into your report' : 'Update on your report', body: note || rows[0].reason, link: '/help' });
  });
}
async function listReviews({ status }, { pageSize, offset }) {
  const vals = []; let w = 'true';
  if (status) { vals.push(status); w = 'r.status = $1'; }
  const [rows, total] = await Promise.all([
    db.query(`SELECT r.id, r.rating, r.body, r.status, r.moderation_note, r.created_at, b.name AS business_name, u.full_name AS author,
                     (SELECT count(*)::int FROM reports rp WHERE rp.target_type = 'REVIEW' AND rp.target_id = r.id AND rp.status IN ('OPEN','INVESTIGATING')) AS open_reports
                FROM reviews r JOIN businesses b ON b.id = r.business_id JOIN users u ON u.id = r.customer_id WHERE ${w} ORDER BY open_reports DESC, r.created_at DESC LIMIT ${pageSize} OFFSET ${offset}`, vals),
    db.query(`SELECT count(*)::int AS n FROM reviews r WHERE ${w}`, vals),
  ]);
  return { items: rows.rows.map((r) => ({ id: r.id, rating: r.rating, body: r.body, status: r.status, moderationNote: r.moderation_note, createdAt: r.created_at, businessName: r.business_name, author: r.author, openReports: r.open_reports })), total: total.rows[0].n };
}
async function moderateReview(ctx, id, { status, note }) {
  await db.tx(async (c) => {
    const r = await c.query('UPDATE reviews SET status = $1, moderation_note = $2 WHERE id = $3 RETURNING business_id', [status, note || null, id]);
    if (!r.rowCount) throw notFound('Review not found');
    await recalcBusinessRating(c, r.rows[0].business_id);
    await audit(ctx, status === 'HIDDEN' ? 'REVIEW_HIDDEN' : 'REVIEW_RESTORED', 'REVIEW', id, { note }, c);
  });
}

// --- announcements, audit, stale -----------------------------------------------------------------------------------
const listAnnouncements = async () => (await db.query('SELECT id, title, body, link, is_active, starts_at, ends_at, sort_order FROM announcements ORDER BY sort_order, created_at DESC')).rows
  .map((a) => ({ id: a.id, title: a.title, body: a.body, link: a.link, isActive: a.is_active, startsAt: a.starts_at, endsAt: a.ends_at, sortOrder: a.sort_order }));
async function saveAnnouncement(ctx, id, i) {
  if (id) {
    const r = await db.query('UPDATE announcements SET title = $1, body = $2, link = $3, is_active = $4, starts_at = $5, ends_at = $6, sort_order = $7 WHERE id = $8 RETURNING id', [i.title, i.body || '', i.link || null, i.isActive, i.startsAt || null, i.endsAt || null, i.sortOrder || 0, id]);
    if (!r.rowCount) throw notFound('Announcement not found');
    await audit(ctx, 'ANNOUNCEMENT_UPDATED', 'ANNOUNCEMENT', id); return id;
  }
  const r = await db.query('INSERT INTO announcements (title, body, link, is_active, starts_at, ends_at, sort_order) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id', [i.title, i.body || '', i.link || null, i.isActive, i.startsAt || null, i.endsAt || null, i.sortOrder || 0]);
  await audit(ctx, 'ANNOUNCEMENT_CREATED', 'ANNOUNCEMENT', r.rows[0].id); return r.rows[0].id;
}
async function deleteAnnouncement(ctx, id) {
  const r = await db.query('DELETE FROM announcements WHERE id = $1 RETURNING id', [id]);
  if (!r.rowCount) throw notFound('Announcement not found');
  await audit(ctx, 'ANNOUNCEMENT_DELETED', 'ANNOUNCEMENT', id);
}
async function listAudit({ pageSize, offset }) {
  const [rows, total] = await Promise.all([
    db.query(`SELECT a.id, a.action, a.target_type, a.target_id, a.details, a.created_at, u.full_name AS admin_name FROM admin_audit_logs a LEFT JOIN users u ON u.id = a.admin_id ORDER BY a.created_at DESC, a.id DESC LIMIT $1 OFFSET $2`, [pageSize, offset]),
    db.query('SELECT count(*)::int AS n FROM admin_audit_logs'),
  ]);
  return { items: rows.rows.map((a) => ({ id: Number(a.id), action: a.action, targetType: a.target_type, targetId: a.target_id, details: a.details, createdAt: a.created_at, adminName: a.admin_name })), total: total.rows[0].n };
}
/** Stale = waiting for a provider response > 24h, or accepted/confirmed but not completed for > 3 days. Nothing is auto-completed. */
async function listStale({ pageSize, offset }) {
  const cond = `(i.status = 'PENDING_RESPONSE' AND i.updated_at < now() - interval '24 hours') OR (i.status IN ('ACCEPTED','READY_FOR_PICKUP','DISPATCHED','ACCEPTED_ARRANGEMENTS_PENDING','CONFIRMED') AND i.updated_at < now() - interval '3 days')`;
  const [rows, total] = await Promise.all([
    db.query(`SELECT i.id, i.type, i.status, i.listing_title, i.updated_at, b.name AS business_name FROM interactions i JOIN businesses b ON b.id = i.business_id WHERE ${cond} ORDER BY i.updated_at LIMIT $1 OFFSET $2`, [pageSize, offset]),
    db.query(`SELECT count(*)::int AS n FROM interactions i WHERE ${cond}`),
  ]);
  return { items: rows.rows.map((r) => ({ id: r.id, type: r.type, status: r.status, listingTitle: r.listing_title, updatedAt: r.updated_at, businessName: r.business_name })), total: total.rows[0].n };
}

module.exports = { stats, listUsers, getUser, setUserStatus, listBusinesses, decideVerification, setFeatured, listListings, moderateListing,
  createCategory, updateCategory, deleteCategory, reorderCategories, createSubcategory, updateSubcategory, deleteSubcategory, createUniversity, updateUniversity,
  listReports, resolveReport, listReviews, moderateReview, listAnnouncements, saveAnnouncement, deleteAnnouncement, listAudit, listStale };
