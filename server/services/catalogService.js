'use strict';
const db = require('../config/db');

async function listUniversities({ includeInactive = false } = {}) {
  const { rows } = await db.query(`SELECT id, name, slug, short_name, city, is_active FROM universities ${includeInactive ? '' : 'WHERE is_active'} ORDER BY name`);
  return rows;
}

async function listCategories({ includeInactive = false } = {}) {
  const cats = await db.query(`SELECT id, name, slug, description, kind, sort_order, is_active, is_featured FROM categories ${includeInactive ? '' : 'WHERE is_active'} ORDER BY sort_order, name`);
  const subs = await db.query(`SELECT id, category_id, name, slug, sort_order, is_active FROM subcategories ${includeInactive ? '' : 'WHERE is_active'} ORDER BY sort_order, name`);
  const byCat = new Map();
  for (const s of subs.rows) { if (!byCat.has(s.category_id)) byCat.set(s.category_id, []); byCat.get(s.category_id).push(s); }
  return cats.rows.map((c) => ({ ...c, subcategories: byCat.get(c.id) || [] }));
}

/** Verifies the category (and optional subcategory) exist, are active, and match. */
async function assertCategory(client, categoryId, subcategoryId) {
  const { badRequest } = require('../utils/http');
  const c = await client.query('SELECT id, kind FROM categories WHERE id = $1 AND is_active', [categoryId]);
  if (!c.rowCount) throw badRequest('Choose an active category');
  if (subcategoryId) {
    const s = await client.query('SELECT 1 FROM subcategories WHERE id = $1 AND category_id = $2 AND is_active', [subcategoryId, categoryId]);
    if (!s.rowCount) throw badRequest('That subcategory does not belong to the chosen category');
  }
  return c.rows[0];
}

module.exports = { listUniversities, listCategories, assertCategory };
