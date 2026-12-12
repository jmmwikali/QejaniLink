'use strict';
const db = require('../config/db');
const { escapeLike } = require('../utils/strings');
const { CARD_SELECT, CARD_FROM, PUBLIC_WHERE, shapeCard } = require('./listingService');
const { BUSINESS_COLS, shape } = require('./businessService');
const promotions = require('./promotionService');
const { listCategories } = require('./catalogService');

/**
 * Ranking is a single SQL expression so it can later include location and paid boosts:
 *   text relevance (title > category > business > description) + rating + verification + recency.
 * Promoted placements are NOT part of this score; they are injected separately, clearly labelled, and rotated.
 */
function listingSearch(q, filters, sort, { limit, offset }) {
  const vals = []; const where = [PUBLIC_WHERE];
  const add = (v) => { vals.push(v); return `$${vals.length}`; };
  let like = null;
  if (q) {
    like = add(`%${escapeLike(q)}%`);
    where.push(`(l.title ILIKE ${like} OR l.description ILIKE ${like} OR b.name ILIKE ${like} OR c.name ILIKE ${like} OR EXISTS (SELECT 1 FROM subcategories sc WHERE sc.id = l.subcategory_id AND sc.name ILIKE ${like}))`);
  }
  if (filters.universityId) where.push(`EXISTS (SELECT 1 FROM business_universities bu WHERE bu.business_id = l.business_id AND bu.university_id = ${add(filters.universityId)})`);
  if (filters.categoryId) where.push(`l.category_id = ${add(filters.categoryId)}`);
  if (filters.subcategoryId) where.push(`l.subcategory_id = ${add(filters.subcategoryId)}`);
  if (filters.businessId) where.push(`l.business_id = ${add(filters.businessId)}`);
  if (filters.type) where.push(`l.listing_type = ${add(filters.type)}`);
  if (filters.method) where.push(`l.interaction_method = ${add(filters.method)}`);
  if (filters.minPrice !== undefined) where.push(`l.price_min >= ${add(filters.minPrice)}`);
  if (filters.maxPrice !== undefined) where.push(`l.price_min <= ${add(filters.maxPrice)}`);
  if (filters.minRating) where.push(`b.rating_avg >= ${add(filters.minRating)}`);
  const whereSql = where.join(' AND ');
  const countVals = [...vals]; // the count query must not receive the score-only parameters added below

  let score = `(COALESCE(b.rating_avg, 0) * 4) + (CASE WHEN b.verification_status = 'VERIFIED' THEN 8 ELSE 0 END) + GREATEST(0, 6 - extract(day from now() - l.created_at) / 10)`;
  if (q) {
    const exact = add(q.toLowerCase()); const prefix = add(`${escapeLike(q)}%`);
    score = `(CASE WHEN lower(l.title) = ${exact} THEN 100 ELSE 0 END) + (CASE WHEN l.title ILIKE ${prefix} THEN 60 WHEN l.title ILIKE ${like} THEN 40 ELSE 0 END)
      + (CASE WHEN c.name ILIKE ${like} THEN 25 ELSE 0 END) + (CASE WHEN b.name ILIKE ${like} THEN 20 ELSE 0 END) + (CASE WHEN l.description ILIKE ${like} THEN 8 ELSE 0 END) + ${score}`;
  }
  const order = { newest: 'l.created_at DESC', price_asc: 'l.price_min ASC NULLS LAST, score DESC', price_desc: 'l.price_min DESC NULLS LAST, score DESC', rating: 'b.rating_avg DESC, b.rating_count DESC, score DESC' }[sort] || 'score DESC, l.created_at DESC';
  return {
    data: { text: `SELECT ${CARD_SELECT}, (${score}) AS score ${CARD_FROM} WHERE ${whereSql} ORDER BY ${order}, l.id LIMIT ${limit} OFFSET ${offset}`, vals },
    count: { text: `SELECT count(*)::int AS n ${CARD_FROM} WHERE ${whereSql}`, vals: countVals },
  };
}

async function businessSearch(q, filters, sort, { limit, offset }) {
  const vals = []; const where = [`b.deleted_at IS NULL AND b.verification_status <> 'SUSPENDED'`];
  const add = (v) => { vals.push(v); return `$${vals.length}`; };
  let like = null;
  if (q) {
    like = add(`%${escapeLike(q)}%`);
    where.push(`(b.name ILIKE ${like} OR b.description ILIKE ${like} OR c.name ILIKE ${like} OR EXISTS (SELECT 1 FROM listings l WHERE l.business_id = b.id AND l.deleted_at IS NULL AND l.is_active AND l.title ILIKE ${like}))`);
  }
  if (filters.universityId) where.push(`EXISTS (SELECT 1 FROM business_universities bu WHERE bu.business_id = b.id AND bu.university_id = ${add(filters.universityId)})`);
  if (filters.categoryId) where.push(`b.category_id = ${add(filters.categoryId)}`);
  if (filters.subcategoryId) where.push(`b.subcategory_id = ${add(filters.subcategoryId)}`);
  if (filters.minRating) where.push(`b.rating_avg >= ${add(filters.minRating)}`);
  const w = where.join(' AND ');
  const countVals = [...vals];
  let score = `(b.rating_avg * 4) + (CASE WHEN b.verification_status = 'VERIFIED' THEN 8 ELSE 0 END)`;
  if (q) {
    const prefix = add(`${escapeLike(q)}%`);
    score = `(CASE WHEN b.name ILIKE ${prefix} THEN 60 WHEN b.name ILIKE ${like} THEN 40 ELSE 0 END) + (CASE WHEN c.name ILIKE ${like} THEN 15 ELSE 0 END) + ${score}`;
  }
  const order = sort === 'newest' ? 'b.created_at DESC' : sort === 'rating' ? 'b.rating_avg DESC, b.rating_count DESC' : 'score DESC, b.created_at DESC';
  const [items, total] = await Promise.all([
    db.query(`SELECT ${BUSINESS_COLS}, c.name AS category_name, (${score}) AS score FROM businesses b JOIN categories c ON c.id = b.category_id WHERE ${w} ORDER BY ${order}, b.id LIMIT ${limit} OFFSET ${offset}`, vals),
    db.query(`SELECT count(*)::int AS n FROM businesses b JOIN categories c ON c.id = b.category_id WHERE ${w}`, countVals),
  ]);
  return { items: items.rows.map((b) => shape(b)), total: total.rows[0].n };
}

async function search(params, paging) {
  const { q, kind = 'all', sort, ...filters } = params;
  const out = { query: q || '', listings: null, businesses: null, promoted: [], suggestions: null };
  const wantListings = kind !== 'businesses'; const wantBusinesses = kind !== 'listings';
  if (wantListings) {
    const { data, count } = listingSearch(q, filters, sort, { limit: paging.pageSize, offset: paging.offset });
    const [items, total] = await Promise.all([db.query(data.text, data.vals), db.query(count.text, count.vals)]);
    out.listings = { items: items.rows.map(shapeCard), total: total.rows[0].n };
    if (paging.page === 1 && (sort === undefined || sort === 'relevance')) {
      const promo = await promotions.promotedListingsForSearch(filters, q);
      const ids = new Set(out.listings.items.map((i) => i.id));
      out.promoted = promo.filter((p) => !ids.has(p.id));
    }
  }
  if (wantBusinesses) out.businesses = await businessSearch(q, filters, sort, { limit: kind === 'all' ? Math.min(paging.pageSize, 6) : paging.pageSize, offset: kind === 'all' ? 0 : paging.offset });
  const empty = (!out.listings || !out.listings.total) && (!out.businesses || !out.businesses.total);
  if (empty) {
    const cats = await listCategories();
    out.suggestions = { message: q ? `Nothing matched “${q}”. Try a broader word, or browse a category.` : 'Nothing matches these filters yet.', categories: cats.slice(0, 8).map((c) => ({ id: c.id, name: c.name })) };
  }
  return out;
}

/** Homepage payload. Everything comes from the database; there is no hardcoded marketplace content. */
async function home({ universityId } = {}) {
  const uniFilter = (alias) => universityId ? `AND EXISTS (SELECT 1 FROM business_universities bu WHERE bu.business_id = ${alias}.id AND bu.university_id = $1)` : '';
  const args = universityId ? [universityId] : [];
  const [announcements, categories, services, products, recentListings, recentBusinesses, organic, promotedBiz] = await Promise.all([
    db.query(`SELECT id, title, body, link FROM announcements WHERE is_active AND (starts_at IS NULL OR starts_at <= now()) AND (ends_at IS NULL OR ends_at > now()) ORDER BY sort_order, created_at DESC LIMIT 5`),
    db.query(`SELECT id, name, slug, description, kind FROM categories WHERE is_active AND is_featured ORDER BY sort_order, name LIMIT 12`),
    db.query(`SELECT ${CARD_SELECT} ${CARD_FROM} WHERE ${PUBLIC_WHERE} AND l.listing_type = 'SERVICE' ${uniFilter('b')} ORDER BY (b.rating_avg * 4 + CASE WHEN b.verification_status = 'VERIFIED' THEN 8 ELSE 0 END) DESC, l.created_at DESC LIMIT 8`, args),
    db.query(`SELECT ${CARD_SELECT} ${CARD_FROM} WHERE ${PUBLIC_WHERE} AND l.listing_type = 'PRODUCT' ${uniFilter('b')} ORDER BY (b.rating_avg * 4 + CASE WHEN b.verification_status = 'VERIFIED' THEN 8 ELSE 0 END) DESC, l.created_at DESC LIMIT 8`, args),
    db.query(`SELECT ${CARD_SELECT} ${CARD_FROM} WHERE ${PUBLIC_WHERE} ${uniFilter('b')} ORDER BY l.created_at DESC LIMIT 8`, args),
    db.query(`SELECT ${BUSINESS_COLS}, c.name AS category_name FROM businesses b JOIN categories c ON c.id = b.category_id WHERE b.deleted_at IS NULL AND b.verification_status <> 'SUSPENDED' ${uniFilter('b')} ORDER BY b.created_at DESC LIMIT 6`, args),
    db.query(`SELECT ${BUSINESS_COLS}, c.name AS category_name FROM businesses b JOIN categories c ON c.id = b.category_id WHERE b.deleted_at IS NULL AND b.verification_status <> 'SUSPENDED' ${uniFilter('b')}
               ORDER BY b.is_featured DESC, (b.rating_avg * 4 + CASE WHEN b.verification_status = 'VERIFIED' THEN 8 ELSE 0 END) DESC, b.created_at DESC LIMIT 8`, args),
    promotions.promotedBusinessesForHome(),
  ]);
  const promotedIds = new Set(promotedBiz.map((b) => b.id));
  const featured = [...promotedBiz, ...organic.rows.map((b) => shape(b, { promoted: false })).filter((b) => !promotedIds.has(b.id))].slice(0, 8);
  return {
    announcements: announcements.rows, categories: categories.rows,
    services: services.rows.map(shapeCard), products: products.rows.map(shapeCard),
    recentListings: recentListings.rows.map(shapeCard), recentBusinesses: recentBusinesses.rows.map((b) => shape(b)),
    featuredBusinesses: featured, promotedListings: await promotions.promotedListingsForHome(),
  };
}

module.exports = { search, home };
