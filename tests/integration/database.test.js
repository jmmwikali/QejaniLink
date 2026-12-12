const h = require('../helpers/app');
const { db } = h;
beforeAll(async () => { await h.setup(); });

test('migrations create every expected table and are idempotent', async () => {
  const names = (await db.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`)).rows.map((r) => r.table_name);
  for (const t of ['users','universities','businesses','business_members','business_universities','categories','subcategories','listings','listing_images','service_options','product_variants','business_hours','business_time_off','interactions','appointment_details','service_request_details','product_orders','interaction_items','interaction_events','saved_businesses','saved_listings','reviews','notifications','reports','promotions','promotion_events','promotion_settings','announcements','admin_audit_logs','password_reset_tokens','schema_migrations']) expect(names).toContain(t);
  const { runMigrations } = require('../../database/migrate');
  expect(await runMigrations({ db, log: () => {} })).toEqual([]);
  expect((await db.query('SELECT count(*)::int AS n FROM schema_migrations')).rows[0].n).toBe(6);
});

describe('constraints', () => {
  let u; let biz; let cat;
  beforeAll(async () => {
    const r = await h.registerUser(); u = r.user.id;
    cat = await h.categoryByName('Nails & Beauty');
    biz = (await db.query(`INSERT INTO businesses (name, slug, category_id, created_by) VALUES ('B','b-con',$1,$2) RETURNING id`, [cat, u])).rows[0].id;
  });
  const listing = (over = {}) => {
    const v = { type: 'SERVICE', method: 'APPOINTMENT', pricing: 'FIXED', min: 10, max: null, slot: 30, ...over };
    return db.query(`INSERT INTO listings (business_id, title, category_id, listing_type, interaction_method, pricing_type, price_min, price_max, slot_minutes) VALUES ($1,'t',$2,$3,$4,$5,$6,$7,$8)`, [biz, cat, v.type, v.method, v.pricing, v.min, v.max, v.slot]);
  };
  test('listing type/method, price and slot checks', async () => {
    await expect(listing({ type: 'SERVICE', method: 'PRODUCT_ORDER' })).rejects.toThrow();
    await expect(listing({ type: 'PRODUCT', method: 'APPOINTMENT' })).rejects.toThrow();
    await expect(listing({ min: null })).rejects.toThrow();
    await expect(listing({ min: -1 })).rejects.toThrow();
    await expect(listing({ pricing: 'RANGE', min: 10, max: 5 })).rejects.toThrow();
    await expect(listing({ slot: null })).rejects.toThrow();
    await expect(listing({ pricing: 'QUOTE', min: null })).resolves.toBeTruthy();
  });
  test('unique email (case-insensitive), roles and statuses', async () => {
    await expect(db.query(`INSERT INTO users (email, password_hash, full_name) VALUES ('DUP@x.dev','h','a')`)).resolves.toBeTruthy();
    await expect(db.query(`INSERT INTO users (email, password_hash, full_name) VALUES ('dup@x.dev','h','a')`)).rejects.toThrow();
    await expect(db.query(`INSERT INTO users (email, password_hash, full_name, role) VALUES ('r@x.dev','h','a','SUPERUSER')`)).rejects.toThrow();
    await expect(db.query(`UPDATE users SET status = 'BANNED' WHERE id = $1`, [u])).rejects.toThrow();
  });
  test('categories in use cannot be deleted (ON DELETE RESTRICT)', async () => {
    await expect(db.query('DELETE FROM categories WHERE id = $1', [cat])).rejects.toThrow();
  });
  test('interactions cannot reference invalid statuses; users with history cannot be deleted', async () => {
    await expect(db.query(`INSERT INTO interactions (customer_id, business_id, listing_title, type, status) VALUES ($1,$2,'x','APPOINTMENT','WHATEVER')`, [u, biz])).rejects.toThrow();
    await db.query(`INSERT INTO interactions (customer_id, business_id, listing_title, type) VALUES ($1,$2,'x','APPOINTMENT')`, [u, biz]);
    await expect(db.query('DELETE FROM users WHERE id = $1', [u])).rejects.toThrow(); // protects history
  });
  test('review rating bounds and one review per interaction', async () => {
    const i = (await db.query(`INSERT INTO interactions (customer_id, business_id, listing_title, type, status) VALUES ($1,$2,'x','APPOINTMENT','COMPLETED') RETURNING id`, [u, biz])).rows[0].id;
    const ins = (rating) => db.query('INSERT INTO reviews (interaction_id, customer_id, business_id, rating) VALUES ($1,$2,$3,$4)', [i, u, biz, rating]);
    await expect(ins(0)).rejects.toThrow(); await expect(ins(6)).rejects.toThrow();
    await expect(ins(5)).resolves.toBeTruthy(); await expect(ins(4)).rejects.toThrow();
  });
  test('product stock cannot go negative; business hours must be coherent', async () => {
    const l = (await db.query(`INSERT INTO listings (business_id, title, category_id, listing_type, interaction_method, price_min, fulfilment_methods) VALUES ($1,'p',$2,'PRODUCT','PRODUCT_ORDER',5,'{PICKUP}') RETURNING id`, [biz, cat])).rows[0].id;
    await expect(db.query(`INSERT INTO product_variants (listing_id, label, stock) VALUES ($1,'v',-1)`, [l])).rejects.toThrow();
    await expect(db.query(`INSERT INTO business_hours (business_id, weekday, opens_at, closes_at) VALUES ($1,1,'18:00','09:00')`, [biz])).rejects.toThrow();
    await expect(db.query(`INSERT INTO business_hours (business_id, weekday, opens_at, closes_at) VALUES ($1,8,'09:00','18:00')`, [biz])).rejects.toThrow();
  });
  test('cascades: deleting a business removes its members and hours but keeps the user', async () => {
    const b2 = (await db.query(`INSERT INTO businesses (name, slug, category_id, created_by) VALUES ('C','c-con',$1,$2) RETURNING id`, [cat, u])).rows[0].id;
    await db.query(`INSERT INTO business_members (business_id, user_id) VALUES ($1,$2)`, [b2, u]);
    await db.query('DELETE FROM businesses WHERE id = $1', [b2]);
    expect((await db.query('SELECT count(*)::int AS n FROM business_members WHERE business_id = $1', [b2])).rows[0].n).toBe(0);
    expect((await db.query('SELECT count(*)::int AS n FROM users WHERE id = $1', [u])).rows[0].n).toBe(1);
  });
});
