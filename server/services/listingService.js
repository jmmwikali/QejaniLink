'use strict';
const db = require('../config/db');
const { notFound, forbidden, badRequest } = require('../utils/http');
const { assertCategory } = require('./catalogService');
const { assertMember } = require('./businessService');
const storage = require('./storage');

const num = (v) => (v === null || v === undefined ? null : Number(v));
function priceLabel(l) {
  if (l.pricing_type === 'QUOTE') return 'Custom quote';
  const f = (n) => `KES ${Number(n).toLocaleString('en-KE')}`;
  if (l.pricing_type === 'STARTING') return `From ${f(l.price_min)}`;
  if (l.pricing_type === 'RANGE') return `${f(l.price_min)} – ${f(l.price_max)}`;
  return f(l.price_min);
}
function shapeCard(r) {
  return {
    id: r.id, title: r.title, listingType: r.listing_type, interactionMethod: r.interaction_method,
    pricingType: r.pricing_type, priceMin: num(r.price_min), priceMax: num(r.price_max), priceLabel: priceLabel(r),
    image: r.image_url || null, categoryName: r.category_name,
    business: { id: r.business_id, name: r.business_name, slug: r.business_slug, verified: r.verification_status === 'VERIFIED', ratingAvg: Number(r.rating_avg || 0), ratingCount: r.rating_count || 0, profileImageUrl: r.business_image },
    isActive: r.is_active, moderationStatus: r.moderation_status, createdAt: r.created_at,
  };
}
const CARD_SELECT = `l.id, l.title, l.listing_type, l.interaction_method, l.pricing_type, l.price_min, l.price_max, l.is_active, l.moderation_status, l.created_at,
  l.business_id, b.name AS business_name, b.slug AS business_slug, b.verification_status, b.rating_avg, b.rating_count, b.profile_image_url AS business_image,
  c.name AS category_name,
  (SELECT url FROM listing_images li WHERE li.listing_id = l.id ORDER BY li.sort_order LIMIT 1) AS image_url`;
const CARD_FROM = `FROM listings l JOIN businesses b ON b.id = l.business_id JOIN categories c ON c.id = l.category_id`;
/** Public visibility rule shared by every public query. */
const PUBLIC_WHERE = `l.deleted_at IS NULL AND l.is_active AND l.moderation_status = 'APPROVED' AND b.deleted_at IS NULL AND b.verification_status <> 'SUSPENDED'`;

function validateShape(input, existing = {}) {
  const v = { ...existing, ...input };
  const pt = v.pricingType; const min = v.priceMin; const max = v.priceMax;
  if (pt !== 'QUOTE' && (min === null || min === undefined)) throw badRequest('Enter a price, or choose "Custom quote"');
  if (pt === 'RANGE' && (max === null || max === undefined || Number(max) < Number(min))) throw badRequest('Maximum price must be at least the minimum price');
  if (v.interactionMethod === 'APPOINTMENT' && !v.slotMinutes) throw badRequest('Choose how long each appointment slot lasts');
  if (v.interactionMethod === 'PRODUCT_ORDER' && !(v.fulfilmentMethods || []).length) throw badRequest('Choose pickup, delivery or both');
  if (v.listingType === 'SERVICE' && v.interactionMethod === 'PRODUCT_ORDER') throw badRequest('Services use appointments or service requests');
  if (v.listingType === 'PRODUCT' && v.interactionMethod !== 'PRODUCT_ORDER') throw badRequest('Products use product orders');
}

async function syncChildren(c, table, listingId, items, cols) {
  const existing = (await c.query(`SELECT id FROM ${table} WHERE listing_id = $1`, [listingId])).rows.map((r) => r.id);
  const keep = new Set();
  let order = 0;
  for (const it of items) {
    const vals = cols.map((col) => it[col.key] === undefined ? null : it[col.key]);
    if (it.id && existing.includes(it.id)) {
      keep.add(it.id);
      await c.query(`UPDATE ${table} SET ${cols.map((col, i) => `${col.db} = $${i + 1}`).join(', ')}, sort_order = $${cols.length + 1} WHERE id = $${cols.length + 2}`, [...vals, order++, it.id]);
    } else {
      await c.query(`INSERT INTO ${table} (listing_id, sort_order, ${cols.map((x) => x.db).join(', ')}) VALUES ($1, $2, ${cols.map((_, i) => `$${i + 3}`).join(', ')})`, [listingId, order++, ...vals]);
    }
  }
  const drop = existing.filter((id) => !keep.has(id));
  if (drop.length) await c.query(`DELETE FROM ${table} WHERE id = ANY($1::uuid[])`, [drop]); // interaction_items.* FKs are ON DELETE SET NULL; label snapshots survive
}
const OPTION_COLS = [{ key: 'groupName', db: 'group_name' }, { key: 'name', db: 'name' }, { key: 'price', db: 'price' }, { key: 'allowQuantity', db: 'allow_quantity' }];
const VARIANT_COLS = [{ key: 'label', db: 'label' }, { key: 'size', db: 'size' }, { key: 'colour', db: 'colour' }, { key: 'price', db: 'price' }, { key: 'stock', db: 'stock' }];

async function writeChildren(c, listingId, input, method) {
  if (input.images) {
    for (const url of input.images) if (!storage.isOwnUrl(url)) throw badRequest('Upload images through QejaniLink first');
    await c.query('DELETE FROM listing_images WHERE listing_id = $1', [listingId]);
    let i = 0; for (const url of input.images) await c.query('INSERT INTO listing_images (listing_id, url, sort_order) VALUES ($1,$2,$3)', [listingId, url, i++]);
  }
  if (input.serviceOptions) {
    if (method === 'PRODUCT_ORDER' && input.serviceOptions.length) throw badRequest('Products use variants, not service options');
    await syncChildren(c, 'service_options', listingId, input.serviceOptions, OPTION_COLS);
  }
  if (input.productVariants) {
    if (method !== 'PRODUCT_ORDER' && input.productVariants.length) throw badRequest('Services use options, not product variants');
    await syncChildren(c, 'product_variants', listingId, input.productVariants, VARIANT_COLS);
  }
}

async function create(user, input) {
  await assertMember(user, input.businessId, { allowSuspended: false });
  validateShape(input);
  const id = await db.tx(async (c) => {
    await assertCategory(c, input.categoryId, input.subcategoryId);
    const { rows } = await c.query(
      `INSERT INTO listings (business_id, title, description, category_id, subcategory_id, listing_type, interaction_method, pricing_type, price_min, price_max, location_text, slot_minutes, fulfilment_methods, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
      [input.businessId, input.title, input.description, input.categoryId, input.subcategoryId || null, input.listingType, input.interactionMethod, input.pricingType,
        input.pricingType === 'QUOTE' ? null : input.priceMin, input.pricingType === 'RANGE' ? input.priceMax : null, input.locationText,
        input.interactionMethod === 'APPOINTMENT' ? input.slotMinutes : null, input.interactionMethod === 'PRODUCT_ORDER' ? input.fulfilmentMethods : [], input.isActive]);
    await writeChildren(c, rows[0].id, input, input.interactionMethod);
    return rows[0].id;
  });
  return getForOwner(user, id);
}

async function loadOwnedRow(user, id) {
  const { rows } = await db.query('SELECT * FROM listings WHERE id = $1 AND deleted_at IS NULL', [id]);
  const l = rows[0];
  if (!l) throw notFound('Listing not found');
  try { await assertMember(user, l.business_id); } catch (e) { throw notFound('Listing not found'); } // do not reveal other businesses' listings
  return l;
}

async function update(user, id, input) {
  const l = await loadOwnedRow(user, id);
  await assertMember(user, l.business_id, { allowSuspended: false });
  const merged = { pricingType: l.pricing_type, priceMin: num(l.price_min), priceMax: num(l.price_max), slotMinutes: l.slot_minutes, fulfilmentMethods: l.fulfilment_methods, listingType: l.listing_type, interactionMethod: l.interaction_method };
  validateShape(input, merged);
  await db.tx(async (c) => {
    if (input.categoryId) await assertCategory(c, input.categoryId, input.subcategoryId);
    const map = { title: 'title', description: 'description', categoryId: 'category_id', subcategoryId: 'subcategory_id', pricingType: 'pricing_type', priceMin: 'price_min', priceMax: 'price_max', locationText: 'location_text', slotMinutes: 'slot_minutes', fulfilmentMethods: 'fulfilment_methods', isActive: 'is_active' };
    const sets = []; const vals = [];
    const next = { ...input };
    if ((input.pricingType || l.pricing_type) === 'QUOTE') { next.priceMin = null; next.priceMax = null; }
    else if ((input.pricingType || l.pricing_type) !== 'RANGE' && (input.pricingType !== undefined || input.priceMax !== undefined)) next.priceMax = null;
    for (const [k, col] of Object.entries(map)) if (next[k] !== undefined) { vals.push(next[k]); sets.push(`${col} = $${vals.length}`); }
    if (input.categoryId && input.subcategoryId === undefined) sets.push('subcategory_id = NULL');
    if (sets.length) { vals.push(id); await c.query(`UPDATE listings SET ${sets.join(', ')}, updated_at = now() WHERE id = $${vals.length}`, vals); }
    await writeChildren(c, id, input, l.interaction_method);
  });
  return getForOwner(user, id);
}

/** Deactivates (soft-deletes) a listing. History in interactions is preserved via snapshots. */
async function remove(user, id) {
  const l = await loadOwnedRow(user, id);
  await db.query('UPDATE listings SET deleted_at = now(), is_active = false, updated_at = now() WHERE id = $1', [l.id]);
}

async function children(listingId) {
  const [images, options, variants] = await Promise.all([
    db.query('SELECT url FROM listing_images WHERE listing_id = $1 ORDER BY sort_order', [listingId]),
    db.query('SELECT id, group_name, name, price, allow_quantity FROM service_options WHERE listing_id = $1 ORDER BY sort_order', [listingId]),
    db.query('SELECT id, label, size, colour, price, stock FROM product_variants WHERE listing_id = $1 ORDER BY sort_order', [listingId]),
  ]);
  return {
    images: images.rows.map((r) => r.url),
    serviceOptions: options.rows.map((o) => ({ id: o.id, groupName: o.group_name, name: o.name, price: num(o.price), allowQuantity: o.allow_quantity })),
    productVariants: variants.rows.map((v) => ({ id: v.id, label: v.label, size: v.size, colour: v.colour, price: num(v.price), stock: v.stock, inStock: v.stock === null || v.stock > 0 })),
  };
}
function shapeFull(l, kids) {
  return {
    id: l.id, businessId: l.business_id, title: l.title, description: l.description, categoryId: l.category_id, subcategoryId: l.subcategory_id,
    listingType: l.listing_type, interactionMethod: l.interaction_method, pricingType: l.pricing_type, priceMin: num(l.price_min), priceMax: num(l.price_max),
    priceLabel: priceLabel(l), currency: l.currency, locationText: l.location_text, slotMinutes: l.slot_minutes, fulfilmentMethods: l.fulfilment_methods,
    isActive: l.is_active, moderationStatus: l.moderation_status, moderationNote: l.moderation_note, createdAt: l.created_at, ...kids,
  };
}
async function getForOwner(user, id) {
  const l = await loadOwnedRow(user, id);
  return shapeFull(l, await children(id));
}

async function listForBusiness(user, businessId, { includeInactive = true } = {}) {
  await assertMember(user, businessId);
  const { rows } = await db.query(`SELECT ${CARD_SELECT}, l.deleted_at ${CARD_FROM} WHERE l.business_id = $1 AND l.deleted_at IS NULL ORDER BY l.created_at DESC`, [businessId]);
  return rows.map(shapeCard);
}

/** Public listing detail. Hidden when inactive/removed/suspended unless the viewer is a member or admin. */
async function getPublic(id, viewer) {
  const { rows } = await db.query(
    `SELECT l.*, b.name AS business_name, b.slug AS business_slug, b.verification_status, b.rating_avg, b.rating_count, b.profile_image_url AS business_image,
            b.phone AS business_phone, b.whatsapp AS business_whatsapp, b.location_text AS business_location, c.name AS category_name, s.name AS subcategory_name
       FROM listings l JOIN businesses b ON b.id = l.business_id JOIN categories c ON c.id = l.category_id LEFT JOIN subcategories s ON s.id = l.subcategory_id
      WHERE l.id = $1 AND l.deleted_at IS NULL AND b.deleted_at IS NULL`, [id]);
  const l = rows[0];
  if (!l) throw notFound('Listing not found');
  const visible = l.is_active && l.moderation_status === 'APPROVED' && l.verification_status !== 'SUSPENDED';
  if (!visible) {
    const member = viewer ? (await db.query('SELECT 1 FROM business_members WHERE business_id = $1 AND user_id = $2', [l.business_id, viewer.id])).rowCount : 0;
    if (!member && !(viewer && viewer.role === 'ADMIN')) throw notFound('Listing not found');
  }
  const { whatsappLink, telLink } = require('../utils/strings');
  let saved = false;
  if (viewer) saved = (await db.query('SELECT 1 FROM saved_listings WHERE user_id = $1 AND listing_id = $2', [viewer.id, id])).rowCount > 0;
  return {
    ...shapeFull(l, await children(id)), categoryName: l.category_name, subcategoryName: l.subcategory_name, saved,
    business: { id: l.business_id, name: l.business_name, slug: l.business_slug, verified: l.verification_status === 'VERIFIED', ratingAvg: Number(l.rating_avg), ratingCount: l.rating_count,
      profileImageUrl: l.business_image, locationText: l.business_location, whatsappUrl: whatsappLink(l.business_whatsapp || l.business_phone, `Hi, I'm interested in "${l.title}" on QejaniLink.`), phoneUrl: telLink(l.business_phone || l.business_whatsapp) },
  };
}

module.exports = { create, update, remove, getForOwner, listForBusiness, getPublic, shapeCard, priceLabel, CARD_SELECT, CARD_FROM, PUBLIC_WHERE, loadOwnedRow };
