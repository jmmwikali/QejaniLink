'use strict';
/** Reference data (universities + categories). Safe for production: no users, no businesses. Idempotent. All of it is editable in the admin dashboard. */
const UNIVERSITIES = [
  { name: 'University of Nairobi', slug: 'university-of-nairobi', short: 'UoN', city: 'Nairobi' },
  { name: 'Kenyatta University', slug: 'kenyatta-university', short: 'KU', city: 'Nairobi' },
  { name: 'Strathmore University', slug: 'strathmore-university', short: 'SU', city: 'Nairobi' },
];
const CATEGORIES = [
  { name: 'Hair & Braiding', kind: 'SERVICE', featured: true, subs: ['Braiding', 'Barber', 'Salon', 'Wigs & Weaves'] },
  { name: 'Nails & Beauty', kind: 'SERVICE', featured: true, subs: ['Nail technician', 'Makeup artist', 'Lashes & Brows'] },
  { name: 'Laundry & Cleaning', kind: 'SERVICE', featured: true, subs: ['Laundry', 'Room cleaning'] },
  { name: 'Design & Creative', kind: 'SERVICE', featured: true, subs: ['Graphic design', 'Photography', 'Video editing'] },
  { name: 'Tech Repair & Printing', kind: 'SERVICE', featured: true, subs: ['Phone repair', 'Laptop repair', 'Printing & binding'] },
  { name: 'Tutoring & Academic Support', kind: 'SERVICE', featured: false, subs: ['Tutoring', 'Proofreading', 'Research support'] },
  { name: 'Fashion & Thrift', kind: 'PRODUCT', featured: true, subs: ['Clothing', 'Shoes & sneakers', 'Jewellery', 'Bags'] },
  { name: 'Beauty Products', kind: 'PRODUCT', featured: false, subs: ['Skincare', 'Hair products', 'Fragrance'] },
  { name: 'Food & Snacks', kind: 'PRODUCT', featured: true, subs: ['Snacks', 'Baked goods', 'Drinks'] },
  { name: 'Phone Accessories', kind: 'PRODUCT', featured: false, subs: ['Cases & stickers', 'Chargers & cables'] },
  { name: 'Handmade & Crafts', kind: 'PRODUCT', featured: false, subs: ['Art', 'Gifts'] },
];
const slug = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function seedReference(db) {
  for (const u of UNIVERSITIES) {
    await db.query('INSERT INTO universities (name, slug, short_name, city) VALUES ($1,$2,$3,$4) ON CONFLICT (slug) DO NOTHING', [u.name, u.slug, u.short, u.city]);
  }
  let order = 1;
  for (const c of CATEGORIES) {
    const r = await db.query(
      `INSERT INTO categories (name, slug, kind, sort_order, is_featured) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id`, [c.name, slug(c.name), c.kind, order++, c.featured]);
    let so = 1;
    for (const s of c.subs) await db.query('INSERT INTO subcategories (category_id, name, slug, sort_order) VALUES ($1,$2,$3,$4) ON CONFLICT (category_id, slug) DO NOTHING', [r.rows[0].id, s, slug(s), so++]);
  }
}
module.exports = { seedReference, UNIVERSITIES, CATEGORIES };
