const h = require('../helpers/app');
let app;
beforeAll(async () => { app = await h.setup(); });

describe('business registration', () => {
  test('creates a business, makes the user a business owner and records membership', async () => {
    const { a } = await h.registerUser();
    const b = await h.createBusiness(a, { name: 'Glow Studio' });
    expect(b.verificationStatus).toBe('UNVERIFIED'); // never auto-verified
    expect(b.slug).toBe('glow-studio');
    expect((await a.get('/api/auth/me')).body.data.user.role).toBe('BUSINESS_OWNER');
    expect((await a.get('/api/businesses/mine')).body.data.businesses).toHaveLength(1);
    expect(b.hours).toHaveLength(7);
  });

  test('validates required fields and rejects unknown categories/universities', async () => {
    const { a } = await h.registerUser();
    const base = { name: 'X Co', categoryId: await h.categoryByName('Nails & Beauty'), universityIds: [await h.universityId()], locationText: 'Gate', phone: '0712000111' };
    expect((await a.post('/api/businesses').send({ ...base, name: 'X' })).status).toBe(422);
    expect((await a.post('/api/businesses').send({ ...base, phone: undefined })).status).toBe(422); // needs a contact
    expect((await a.post('/api/businesses').send({ ...base, universityIds: [] })).status).toBe(422);
    expect((await a.post('/api/businesses').send({ ...base, universityIds: ['11111111-1111-4111-8111-111111111111'] })).status).toBe(400);
    expect((await a.post('/api/businesses').send({ ...base, categoryId: '11111111-1111-4111-8111-111111111111' })).status).toBe(400);
    expect((await a.post('/api/businesses').send({ ...base, subcategoryId: await h.subByName('Clothing') })).status).toBe(400); // wrong category
    expect((await a.post('/api/businesses').send({ ...base, profileImageUrl: 'https://evil.example/a.png' })).status).toBe(400);
  });

  test('requires sign-in; only the owner can edit; others see 404 on the management view', async () => {
    const anon = await h.agent();
    expect((await anon.post('/api/businesses').send({})).status).toBe(401);
    const owner = await h.registerUser();
    const b = await h.createBusiness(owner.a);
    const stranger = await h.registerUser();
    expect((await stranger.a.patch(`/api/businesses/${b.id}`).send({ name: 'Hijacked' })).status).toBe(404);
    expect((await stranger.a.put(`/api/businesses/${b.id}/hours`).send({ hours: [], timeOff: [] })).status).toBe(404);
    expect((await stranger.a.get(`/api/businesses/${b.id}/manage`)).status).toBe(404);
    expect((await stranger.a.get(`/api/businesses/${b.id}/dashboard`)).status).toBe(404);
    expect((await owner.a.patch(`/api/businesses/${b.id}`).send({ name: 'Renamed Studio' })).body.data.business.name).toBe('Renamed Studio');
  });

  test('public profile hides private details but exposes WhatsApp contact link', async () => {
    const owner = await h.registerUser({ email: 'ownerpriv@test.dev' });
    const b = await h.createBusiness(owner.a, { name: 'Public Co', whatsapp: '0722333444' });
    const anon = await h.agent();
    const res = await anon.get(`/api/businesses/${b.slug}`);
    expect(res.status).toBe(200);
    expect(res.body.data.business.whatsappUrl).toMatch(/^https:\/\/wa\.me\/254722333444/);
    expect(JSON.stringify(res.body)).not.toMatch(/ownerpriv@test\.dev/);
  });

  test('verification workflow: request -> pending, and cannot be requested twice', async () => {
    const owner = await h.registerUser();
    const b = await h.createBusiness(owner.a);
    expect((await owner.a.post(`/api/businesses/${b.id}/request-verification`).send({})).body.data.business.verificationStatus).toBe('PENDING');
    expect((await owner.a.post(`/api/businesses/${b.id}/request-verification`).send({})).status).toBe(409);
  });

  test('opening hours validation and persistence', async () => {
    const owner = await h.registerUser();
    const b = await h.createBusiness(owner.a);
    const bad = await owner.a.put(`/api/businesses/${b.id}/hours`).send({ hours: [{ weekday: 1, isClosed: false, opensAt: '18:00', closesAt: '09:00' }], timeOff: [] });
    expect(bad.status).toBe(400);
    const ok = await owner.a.put(`/api/businesses/${b.id}/hours`).send({ hours: [{ weekday: 1, isClosed: false, opensAt: '09:00', closesAt: '17:00', breakStart: '12:00', breakEnd: '13:00' }], timeOff: [{ date: '2030-01-01', reason: 'Holiday' }] });
    expect(ok.status).toBe(200);
    expect(ok.body.data.business.hours.find((x) => x.weekday === 1).breakStart).toBe('12:00');
  });
});

describe('image references', () => {
  test('accepts a local /uploads/ path from our own storage and rejects dangerous or foreign values', async () => {
    const o = await h.registerUser(); const b = await h.createBusiness(o.a);
    const upd = (v) => o.a.patch(`/api/businesses/${b.id}`).send({ profileImageUrl: v });
    expect((await upd(h.fakeImage())).status).toBe(200);
    expect((await upd(h.fakeImage())).body.data.business.profileImageUrl).toBe('/uploads/test/1.png');
    expect((await upd('javascript:alert(1)')).status).toBe(422);
    expect((await upd('data:image/png;base64,AAAA')).status).toBe(422);
    expect((await upd('/uploads/../etc/passwd')).status).toBe(422);
    expect((await upd('https://evil.example/a.png')).status).toBe(400); // well-formed, but not from our storage
    expect((await upd(null)).status).toBe(200);
    expect((await o.a.patch('/api/auth/me').send({ avatarUrl: h.fakeImage() })).status).toBe(200);
  });
});

describe('listings', () => {
  test('creates service and product listings with options and variants', async () => {
    const owner = await h.registerUser();
    const b = await h.createBusiness(owner.a);
    const svc = await h.createListing(owner.a, b.id);
    expect(svc.serviceOptions).toHaveLength(1);
    expect(svc.priceLabel).toBe('KES 800');
    const prod = await h.createListing(owner.a, b.id, {
      title: 'Hoodie', categoryId: await h.categoryByName('Fashion & Thrift'), subcategoryId: await h.subByName('Clothing'), listingType: 'PRODUCT', interactionMethod: 'PRODUCT_ORDER',
      slotMinutes: undefined, serviceOptions: [], fulfilmentMethods: ['PICKUP'], productVariants: [{ label: 'Hoodie', size: 'M', colour: 'Black', stock: 5 }] });
    expect(prod.productVariants[0].stock).toBe(5);
  });

  test('rejects inconsistent type/method, missing price, bad range and missing slot length', async () => {
    const owner = await h.registerUser();
    const b = await h.createBusiness(owner.a);
    const body = (o) => ({ businessId: b.id, title: 'Thing', categoryId: null, listingType: 'SERVICE', interactionMethod: 'APPOINTMENT', pricingType: 'FIXED', priceMin: 100, slotMinutes: 30, ...o });
    const categoryId = await h.categoryByName('Nails & Beauty');
    const post = (o) => owner.a.post('/api/listings').send(body({ categoryId, ...o }));
    expect((await post({ interactionMethod: 'PRODUCT_ORDER', fulfilmentMethods: ['PICKUP'] })).status).toBe(400);
    expect((await post({ priceMin: undefined })).status).toBe(400);
    expect((await post({ pricingType: 'RANGE', priceMin: 500, priceMax: 100 })).status).toBe(400);
    expect((await post({ slotMinutes: undefined })).status).toBe(400);
    expect((await post({ listingType: 'PRODUCT', interactionMethod: 'PRODUCT_ORDER', slotMinutes: undefined })).status).toBe(400); // needs pickup/delivery
    expect((await post({ pricingType: 'QUOTE', priceMin: undefined })).status).toBe(201); // quote needs no price
  });

  test('a business owner cannot edit, view or delete another business’s listing', async () => {
    const o1 = await h.registerUser(); const o2 = await h.registerUser();
    const b1 = await h.createBusiness(o1.a); const b2 = await h.createBusiness(o2.a);
    const l1 = await h.createListing(o1.a, b1.id);
    expect((await o2.a.patch(`/api/listings/${l1.id}`).send({ title: 'Stolen' })).status).toBe(404);
    expect((await o2.a.delete(`/api/listings/${l1.id}`)).status).toBe(404);
    expect((await o2.a.get(`/api/listings/${l1.id}/manage`)).status).toBe(404);
    expect((await o2.a.post('/api/listings').send({ businessId: b1.id, title: 'Injected', categoryId: await h.categoryByName('Nails & Beauty'), listingType: 'SERVICE', interactionMethod: 'APPOINTMENT', priceMin: 10, slotMinutes: 30 })).status).toBe(404);
    expect((await o1.a.patch(`/api/listings/${l1.id}`).send({ title: 'Mine, edited' })).body.data.listing.title).toBe('Mine, edited');
    expect(b2.id).not.toBe(b1.id);
  });

  test('the interaction method and type cannot be changed through update', async () => {
    const o = await h.registerUser(); const b = await h.createBusiness(o.a); const l = await h.createListing(o.a, b.id);
    expect((await o.a.patch(`/api/listings/${l.id}`).send({ interactionMethod: 'PRODUCT_ORDER' })).status).toBe(422);
  });

  test('updating options keeps ids stable and removes dropped options', async () => {
    const o = await h.registerUser(); const b = await h.createBusiness(o.a);
    const l = await h.createListing(o.a, b.id, { serviceOptions: [{ groupName: 'Style', name: 'A', price: 100 }, { groupName: 'Style', name: 'B', price: 200 }] });
    const keep = l.serviceOptions[0];
    const res = await o.a.patch(`/api/listings/${l.id}`).send({ serviceOptions: [{ id: keep.id, groupName: 'Style', name: 'A2', price: 150 }, { groupName: 'Style', name: 'C', price: 300 }] });
    const opts = res.body.data.listing.serviceOptions;
    expect(opts.map((x) => x.name)).toEqual(['A2', 'C']);
    expect(opts[0].id).toBe(keep.id);
  });

  test('suspended businesses cannot create listings and are hidden from the public', async () => {
    const o = await h.registerUser(); const b = await h.createBusiness(o.a); const l = await h.createListing(o.a, b.id);
    await h.db.query(`UPDATE businesses SET verification_status = 'SUSPENDED' WHERE id = $1`, [b.id]);
    const res = await o.a.post('/api/listings').send({ businessId: b.id, title: 'Another', categoryId: await h.categoryByName('Nails & Beauty'), listingType: 'SERVICE', interactionMethod: 'APPOINTMENT', priceMin: 10, slotMinutes: 30 });
    expect(res.status).toBe(403);
    const anon = await h.agent();
    expect((await anon.get(`/api/businesses/${b.slug}`)).status).toBe(404);
    expect((await anon.get(`/api/listings/${l.id}`)).status).toBe(404);
    expect((await o.a.get(`/api/businesses/${b.slug}`)).status).toBe(200); // owner can still see it
  });

  test('deactivated and deleted listings disappear publicly but remain for the owner', async () => {
    const o = await h.registerUser(); const b = await h.createBusiness(o.a); const l = await h.createListing(o.a, b.id);
    const anon = await h.agent();
    expect((await anon.get(`/api/listings/${l.id}`)).status).toBe(200);
    await o.a.patch(`/api/listings/${l.id}`).send({ isActive: false });
    expect((await anon.get(`/api/listings/${l.id}`)).status).toBe(404);
    expect((await o.a.get(`/api/listings/${l.id}`)).status).toBe(200);
    await o.a.delete(`/api/listings/${l.id}`);
    expect((await o.a.get(`/api/listings/${l.id}`)).status).toBe(404);
  });
});

describe('saved items', () => {
  test('save and unsave businesses and listings; requires auth', async () => {
    const o = await h.registerUser(); const b = await h.createBusiness(o.a); const l = await h.createListing(o.a, b.id);
    const c = await h.registerUser();
    expect((await (await h.agent()).get('/api/saved')).status).toBe(401);
    expect((await c.a.put(`/api/saved/businesses/${b.id}`).send({})).status).toBe(200);
    expect((await c.a.put(`/api/saved/listings/${l.id}`).send({})).status).toBe(200);
    const saved = (await c.a.get('/api/saved')).body.data;
    expect(saved.businesses).toHaveLength(1); expect(saved.listings).toHaveLength(1);
    expect((await c.a.get(`/api/listings/${l.id}`)).body.data.listing.saved).toBe(true);
    await c.a.delete(`/api/saved/businesses/${b.id}`);
    expect((await c.a.get('/api/saved')).body.data.businesses).toHaveLength(0);
    expect((await c.a.put('/api/saved/businesses/11111111-1111-4111-8111-111111111111').send({})).status).toBe(404);
  });
});