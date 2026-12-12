const h = require('../helpers/app');
let app; let seller;
beforeAll(async () => {
  app = await h.setup();
  seller = await h.registerUser();
  const nails = await h.createBusiness(seller.a, { name: 'Glow Nails' });
  await h.createListing(seller.a, nails.id, { title: 'Gel manicure', priceMin: 800 });
  await h.createListing(seller.a, nails.id, { title: 'Acrylic set', description: 'Includes a gel top coat', pricingType: 'STARTING', priceMin: 2000 });
  const shop = await h.registerUser();
  const biz = await h.createBusiness(shop.a, { name: 'Gelato Corner', categoryId: await h.categoryByName('Food & Snacks'), subcategoryId: await h.subByName('Snacks') });
  await h.createListing(shop.a, biz.id, { title: 'Mandazi pack', categoryId: await h.categoryByName('Food & Snacks'), subcategoryId: await h.subByName('Snacks'), listingType: 'PRODUCT', interactionMethod: 'PRODUCT_ORDER', priceMin: 100, slotMinutes: undefined, serviceOptions: [], fulfilmentMethods: ['PICKUP'] });
  for (let i = 0; i < 14; i++) await h.createListing(seller.a, nails.id, { title: `Bulk service ${i}`, priceMin: 100 + i });
});
const search = async (qs) => (await (await h.agent()).get('/api/search?' + qs)).body.data;

describe('search & discovery', () => {
  test('ranks title matches above description matches', async () => {
    const r = await search('q=gel&kind=listings');
    expect(r.listings.items[0].title).toBe('Gel manicure');
    expect(r.listings.items.map((i) => i.title)).toContain('Acrylic set');
  });
  test('searches businesses, categories and products', async () => {
    expect((await search('q=glow&kind=businesses')).businesses.items[0].name).toBe('Glow Nails');
    expect((await search('q=food&kind=listings')).listings.items[0].title).toBe('Mandazi pack');
    expect((await search('q=gelato')).businesses.items.map((b) => b.name)).toContain('Gelato Corner');
  });
  test('filters: type, price, category, university, method', async () => {
    expect((await search('type=PRODUCT&kind=listings')).listings.items.every((i) => i.listingType === 'PRODUCT')).toBe(true);
    const cheap = await search(`maxPrice=500&kind=listings&q=service`);
    expect(cheap.listings.items.every((i) => i.priceMin <= 500)).toBe(true);
    const cat = await search(`categoryId=${await h.categoryByName('Food & Snacks')}&kind=listings`);
    expect(cat.listings.total).toBe(1);
    expect((await search(`universityId=${await h.universityId()}&kind=listings`)).listings.total).toBeGreaterThan(10);
    expect((await search('universityId=11111111-1111-4111-8111-111111111111&kind=listings')).listings.total).toBe(0);
    expect((await search('method=PRODUCT_ORDER&kind=listings')).listings.total).toBe(1);
  });
  test('can filter listings to a single business', async () => {
    const id = (await h.db.query("SELECT id FROM businesses WHERE name = 'Gelato Corner'")).rows[0].id;
    const r = await search(`businessId=${id}&kind=listings`);
    expect(r.listings.total).toBe(1); expect(r.listings.items[0].title).toBe('Mandazi pack');
  });
  test('sorting by price works', async () => {
    const asc = (await search('sort=price_asc&kind=listings&pageSize=50')).listings.items.map((i) => i.priceMin);
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
  });
  test('paginates without loading everything', async () => {
    const p1 = await search('kind=listings&pageSize=5&page=1'); const p2 = await search('kind=listings&pageSize=5&page=2');
    expect(p1.listings.items).toHaveLength(5); expect(p2.listings.items).toHaveLength(5);
    expect(p1.pagination.totalPages).toBeGreaterThanOrEqual(3);
    expect(p1.listings.items.map((i) => i.id).filter((id) => p2.listings.items.some((j) => j.id === id))).toHaveLength(0);
  });
  test('empty results come with helpful suggestions; LIKE wildcards are escaped; SQL injection is inert', async () => {
    const none = await search('q=zzzzqqq');
    expect(none.suggestions.categories.length).toBeGreaterThan(0);
    expect((await search('q=%25')).listings.total).toBe(0);
    expect((await (await h.agent()).get(`/api/search?q=${encodeURIComponent("'; DROP TABLE users; --")}`)).status).toBe(200);
    expect((await h.db.query('SELECT count(*)::int AS n FROM users')).rows[0].n).toBeGreaterThan(0);
    expect((await (await h.agent()).get('/api/search?page=0')).status).toBe(422);
    expect((await (await h.agent()).get('/api/search?type=BOGUS')).status).toBe(422);
  });
  test('inactive listings and suspended businesses never appear', async () => {
    const o = await h.registerUser(); const b = await h.createBusiness(o.a, { name: 'Hidden Gem' });
    const l = await h.createListing(o.a, b.id, { title: 'Uniquehiddenthing' });
    expect((await search('q=uniquehiddenthing&kind=listings')).listings.total).toBe(1);
    await o.a.patch(`/api/listings/${l.id}`).send({ isActive: false });
    expect((await search('q=uniquehiddenthing&kind=listings')).listings.total).toBe(0);
    await o.a.patch(`/api/listings/${l.id}`).send({ isActive: true });
    await h.db.query(`UPDATE businesses SET verification_status = 'SUSPENDED' WHERE id = $1`, [b.id]);
    expect((await search('q=uniquehiddenthing&kind=listings')).listings.total).toBe(0);
    expect((await search('q=hidden gem&kind=businesses')).businesses.total).toBe(0);
  });
  test('homepage returns database content for each section', async () => {
    const home = (await (await h.agent()).get('/api/home')).body.data;
    expect(home.categories.length).toBeGreaterThan(3);
    expect(home.services.length).toBeGreaterThan(0); expect(home.products.length).toBeGreaterThan(0);
    expect(home.recentBusinesses.length).toBeGreaterThan(0); expect(home.featuredBusinesses.length).toBeGreaterThan(0);
  });
});
