const h = require('../helpers/app');
let app; let admin;
beforeAll(async () => {
  app = await h.setup();
  const u = await h.registerUser({ email: 'root@test.dev' });
  await h.makeAdmin('root@test.dev');
  admin = await h.loginAs('root@test.dev');
});

describe('admin access control', () => {
  test('anonymous, customers and business owners cannot reach admin routes', async () => {
    const anon = await h.agent();
    expect((await anon.get('/api/admin/stats')).status).toBe(401);
    const c = await h.registerUser();
    for (const path of ['/api/admin/stats', '/api/admin/users', '/api/admin/businesses', '/api/admin/audit-logs', '/api/admin/promotions/settings']) expect((await c.a.get(path)).status).toBe(403);
    const o = await h.registerUser(); await h.createBusiness(o.a);
    expect((await o.a.get('/api/admin/users')).status).toBe(403);
    expect((await o.a.post('/api/admin/categories').send({ name: 'Sneaky' })).status).toBe(403);
  });
  test('a limited admin only reaches the areas they were granted', async () => {
    await h.registerUser({ email: 'limited@test.dev' });
    await h.makeAdmin('limited@test.dev', ['reports']);
    const a = await h.loginAs('limited@test.dev');
    expect((await a.get('/api/admin/reports')).status).toBe(200);
    expect((await a.get('/api/admin/users')).status).toBe(403);
    expect((await a.post('/api/admin/categories').send({ name: 'Nope' })).status).toBe(403);
    expect((await a.get('/api/admin/audit-logs')).status).toBe(403);
  });
  test('stats are real counts', async () => {
    const s = (await admin.get('/api/admin/stats')).body.data;
    const count = (await h.db.query('SELECT count(*)::int AS n FROM users')).rows[0].n;
    expect(s.users).toBe(count);
    expect(s).toHaveProperty('pendingVerifications');
  });
});

describe('user management', () => {
  test('suspend revokes the session immediately; reactivate restores login; audit logged; admins cannot suspend themselves', async () => {
    const { a, user, email } = await h.registerUser({ email: 'victim@test.dev' });
    expect((await admin.get('/api/admin/users?q=victim')).body.data.items).toHaveLength(1);
    expect((await admin.patch(`/api/admin/users/${user.id}/status`).send({ status: 'SUSPENDED', reason: 'Spam' })).status).toBe(200);
    expect((await a.get('/api/auth/me')).body.data.user).toBeNull();
    expect((await (await h.agent()).post('/api/auth/login').send({ email, password: 'Password123' })).status).toBe(403);
    await admin.patch(`/api/admin/users/${user.id}/status`).send({ status: 'ACTIVE' });
    expect((await (await h.agent()).post('/api/auth/login').send({ email, password: 'Password123' })).status).toBe(200);
    const me = (await admin.get('/api/auth/me')).body.data.user;
    expect((await admin.patch(`/api/admin/users/${me.id}/status`).send({ status: 'SUSPENDED' })).status).toBe(403);
    const logs = (await admin.get('/api/admin/audit-logs')).body.data.items.map((l) => l.action);
    expect(logs).toEqual(expect.arrayContaining(['USER_SUSPENDED', 'USER_REACTIVATED']));
    expect((await admin.get(`/api/admin/users/${user.id}`)).body.data.user.email).toBe('victim@test.dev');
  });
});

describe('business verification and suspension', () => {
  test('verify, reject (needs reason), suspend hides publicly, reactivate restores previous status; owners are notified', async () => {
    const o = await h.registerUser(); const b = await h.createBusiness(o.a, { name: 'Verify Me' });
    await o.a.post(`/api/businesses/${b.id}/request-verification`).send({});
    expect((await admin.get('/api/admin/businesses?status=PENDING')).body.data.items.some((x) => x.id === b.id)).toBe(true);
    expect((await admin.post(`/api/admin/businesses/${b.id}/decision`).send({ decision: 'REJECT' })).status).toBe(400);
    expect((await admin.post(`/api/admin/businesses/${b.id}/decision`).send({ decision: 'REJECT', note: 'Need clearer photo' })).status).toBe(200);
    expect((await o.a.get(`/api/businesses/${b.id}/manage`)).body.data.business.verificationStatus).toBe('REJECTED');
    await admin.post(`/api/admin/businesses/${b.id}/decision`).send({ decision: 'VERIFY' });
    expect((await (await h.agent()).get(`/api/businesses/${b.slug}`)).body.data.business.verificationStatus).toBe('VERIFIED');
    expect((await admin.post(`/api/admin/businesses/${b.id}/decision`).send({ decision: 'SUSPEND' })).status).toBe(400);
    await admin.post(`/api/admin/businesses/${b.id}/decision`).send({ decision: 'SUSPEND', note: 'Fraud complaints' });
    expect((await (await h.agent()).get(`/api/businesses/${b.slug}`)).status).toBe(404);
    expect((await admin.post(`/api/admin/businesses/${b.id}/decision`).send({ decision: 'VERIFY' })).status).toBe(409);
    await admin.post(`/api/admin/businesses/${b.id}/decision`).send({ decision: 'REACTIVATE' });
    expect((await (await h.agent()).get(`/api/businesses/${b.slug}`)).body.data.business.verificationStatus).toBe('VERIFIED');
    const notes = (await o.a.get('/api/notifications')).body.data.notifications.filter((n) => n.type === 'VERIFICATION_DECISION');
    expect(notes.length).toBe(4);
  });
  test('non-admin cannot verify their own business', async () => {
    const o = await h.registerUser(); const b = await h.createBusiness(o.a);
    expect((await o.a.post(`/api/admin/businesses/${b.id}/decision`).send({ decision: 'VERIFY' })).status).toBe(403);
  });
});

describe('listings, categories, universities', () => {
  test('moderation removes a listing from public view and notifies the owner; restore brings it back', async () => {
    const o = await h.registerUser(); const b = await h.createBusiness(o.a); const l = await h.createListing(o.a, b.id);
    expect((await admin.post(`/api/admin/listings/${l.id}/moderate`).send({ decision: 'REMOVE' })).status).toBe(400);
    await admin.post(`/api/admin/listings/${l.id}/moderate`).send({ decision: 'REMOVE', note: 'Prohibited item' });
    const anon = await h.agent();
    expect((await anon.get(`/api/listings/${l.id}`)).status).toBe(404);
    expect((await o.a.get(`/api/listings/${l.id}/manage`)).body.data.listing.moderationNote).toBe('Prohibited item');
    await admin.post(`/api/admin/listings/${l.id}/moderate`).send({ decision: 'RESTORE' });
    expect((await anon.get(`/api/listings/${l.id}`)).status).toBe(200);
    expect((await o.a.get('/api/notifications')).body.data.notifications.filter((n) => n.type === 'LISTING_MODERATION')).toHaveLength(2);
  });
  test('categories: create, subcategory, update, reorder; deletion is blocked while in use; unused can be deleted', async () => {
    const id = (await admin.post('/api/admin/categories').send({ name: 'Pet Care', kind: 'SERVICE' })).body.data.id;
    const sub = (await admin.post(`/api/admin/categories/${id}/subcategories`).send({ name: 'Dog walking' })).body.data.id;
    expect((await admin.delete(`/api/admin/categories/${id}`)).status).toBe(409); // has a subcategory
    expect((await admin.delete(`/api/admin/subcategories/${sub}`)).status).toBe(200);
    const o = await h.registerUser();
    await o.a.post('/api/businesses').send({ name: 'Paws', categoryId: id, universityIds: [await h.universityId()], locationText: 'Gate', phone: '0712000111' });
    expect((await admin.delete(`/api/admin/categories/${id}`)).status).toBe(409); // used by a business
    expect((await admin.patch(`/api/admin/categories/${id}`).send({ isActive: false })).status).toBe(200);
    const o2 = await h.registerUser();
    expect((await o2.a.post('/api/businesses').send({ name: 'Paws 2', categoryId: id, universityIds: [await h.universityId()], locationText: 'Gate', phone: '0712000111' })).status).toBe(400); // inactive category
    expect((await (await h.agent()).get('/api/categories')).body.data.categories.some((c) => c.id === id)).toBe(false);
    const empty = (await admin.post('/api/admin/categories').send({ name: 'Temp cat' })).body.data.id;
    expect((await admin.delete(`/api/admin/categories/${empty}`)).status).toBe(200);
    const all = (await admin.get('/api/admin/categories')).body.data.categories.map((c) => c.id).reverse();
    expect((await admin.put('/api/admin/categories/reorder').send({ ids: all })).status).toBe(200);
    expect((await h.db.query('SELECT id FROM categories ORDER BY sort_order LIMIT 1')).rows[0].id).toBe(all[0]);
  });
  test('universities: add, edit, deactivate (deactivated cannot be chosen for new businesses)', async () => {
    const id = (await admin.post('/api/admin/universities').send({ name: 'Moi University', shortName: 'Moi', city: 'Eldoret' })).body.data.id;
    expect((await admin.patch(`/api/admin/universities/${id}`).send({ city: 'Eldoret Town' })).status).toBe(200);
    expect((await (await h.agent()).get('/api/universities')).body.data.universities.some((u) => u.id === id)).toBe(true);
    await admin.patch(`/api/admin/universities/${id}`).send({ isActive: false });
    expect((await (await h.agent()).get('/api/universities')).body.data.universities.some((u) => u.id === id)).toBe(false);
    const o = await h.registerUser();
    expect((await o.a.post('/api/businesses').send({ name: 'Moi Shop', categoryId: await h.categoryByName('Nails & Beauty'), universityIds: [id], locationText: 'x1', phone: '0712000111' })).status).toBe(400);
  });
});

describe('reports and reviews moderation', () => {
  test('report flow: customer reports, admin investigates and resolves, reporter is notified, duplicates blocked', async () => {
    const o = await h.registerUser(); const b = await h.createBusiness(o.a);
    const c = await h.registerUser();
    const r = await c.a.post('/api/reports').send({ targetType: 'BUSINESS', targetId: b.id, reason: 'Never showed up', details: 'Waited an hour' });
    expect(r.status).toBe(201);
    expect((await c.a.post('/api/reports').send({ targetType: 'BUSINESS', targetId: b.id, reason: 'Again' })).status).toBe(409);
    expect((await c.a.post('/api/reports').send({ targetType: 'BUSINESS', targetId: '11111111-1111-4111-8111-111111111111', reason: 'Ghost' })).status).toBe(404);
    expect((await c.a.get('/api/admin/reports')).status).toBe(403);
    const id = r.body.data.report.id;
    expect((await admin.get('/api/admin/reports?status=OPEN')).body.data.items.some((x) => x.id === id)).toBe(true);
    expect((await admin.post(`/api/admin/reports/${id}/resolve`).send({ status: 'RESOLVED' })).status).toBe(400);
    await admin.post(`/api/admin/reports/${id}/resolve`).send({ status: 'RESOLVED', note: 'Warned the business' });
    expect((await c.a.get('/api/reports/mine')).body.data.reports[0].status).toBe('RESOLVED');
    expect((await c.a.get('/api/notifications')).body.data.notifications[0].type).toBe('SUPPORT_RESPONSE');
  });
  test('hiding a review removes it from public listings and recalculates the rating', async () => {
    const o = await h.registerUser(); const b = await h.createBusiness(o.a); const l = await h.createListing(o.a, b.id);
    const c = await h.registerUser();
    const it = (await c.a.post('/api/appointments').send({ listingId: l.id, startsAt: h.futureSlot(3, '10:00'), optionIds: [l.serviceOptions[0].id] })).body.data.interaction;
    await o.a.post(`/api/interactions/${it.id}/actions`).send({ action: 'ACCEPT' });
    await o.a.post(`/api/interactions/${it.id}/actions`).send({ action: 'COMPLETE' });
    const rv = (await c.a.post('/api/reviews').send({ interactionId: it.id, rating: 1, body: 'Fake complaint' })).body.data.review;
    const anon = await h.agent();
    expect((await anon.get(`/api/businesses/${b.slug}`)).body.data.business.ratingAvg).toBe(1);
    expect((await c.a.post('/api/admin/reviews/' + rv.id + '/moderate').send({ status: 'HIDDEN' })).status).toBe(403);
    expect((await admin.post(`/api/admin/reviews/${rv.id}/moderate`).send({ status: 'HIDDEN', note: 'Fraudulent' })).status).toBe(200);
    const biz = (await anon.get(`/api/businesses/${b.slug}`)).body.data.business;
    expect(biz.ratingAvg).toBe(0); expect(biz.ratingCount).toBe(0);
    expect((await anon.get(`/api/businesses/${b.id}/reviews`)).body.data.reviews).toHaveLength(0);
  });
});

describe('promotions and homepage', () => {
  test('promotions are off by default; settings enable them; limits and duration rules apply; promoted items are labelled', async () => {
    const o = await h.registerUser(); const b = await h.createBusiness(o.a, { name: 'Promo Biz' });
    const now = Date.now(); const day = 86400000;
    const body = { businessId: b.id, placement: 'HOME_FEATURED_BUSINESS', startsAt: new Date(now - 1000).toISOString(), endsAt: new Date(now + 3 * day).toISOString() };
    expect((await admin.post('/api/admin/promotions').send(body)).status).toBe(409); // disabled
    await admin.patch('/api/admin/promotions/settings/HOME_FEATURED_BUSINESS').send({ isEnabled: true, pricePerDay: 200, maxActive: 1, label: 'Sponsored' });
    expect((await admin.post('/api/admin/promotions').send({ ...body, endsAt: new Date(now + 90 * day).toISOString() })).status).toBe(400); // too long
    const created = await admin.post('/api/admin/promotions').send(body);
    expect(created.status).toBe(201);
    const o2 = await h.registerUser(); const b2 = await h.createBusiness(o2.a, { name: 'Promo Two' });
    expect((await admin.post('/api/admin/promotions').send({ ...body, businessId: b2.id })).status).toBe(409); // limit reached
    const home = (await (await h.agent()).get('/api/home')).body.data;
    const featured = home.featuredBusinesses.find((x) => x.id === b.id);
    expect(featured.promoted).toBe(true); expect(featured.promotedLabel).toBe('Sponsored');
    expect(home.featuredBusinesses.filter((x) => x.id === b.id)).toHaveLength(1);
    await admin.patch(`/api/admin/promotions/${created.body.data.id}`).send({ status: 'PAUSED' });
    expect((await (await h.agent()).get('/api/home')).body.data.featuredBusinesses.find((x) => x.id === b.id).promoted).toBe(false);
  });
  test('announcements and featured flags drive the homepage', async () => {
    const id = (await admin.post('/api/admin/announcements').send({ title: 'Welcome back, comrades', body: 'Semester start deals', isActive: true })).body.data.id;
    expect((await (await h.agent()).get('/api/home')).body.data.announcements.some((a) => a.title === 'Welcome back, comrades')).toBe(true);
    await admin.put(`/api/admin/announcements/${id}`).send({ title: 'Welcome back, comrades', isActive: false });
    expect((await (await h.agent()).get('/api/home')).body.data.announcements.some((a) => a.id === id)).toBe(false);
    const o = await h.registerUser(); const b = await h.createBusiness(o.a, { name: 'Featured Pick' });
    await admin.patch(`/api/admin/businesses/${b.id}/featured`).send({ featured: true });
    expect((await (await h.agent()).get('/api/home')).body.data.featuredBusinesses.some((x) => x.id === b.id)).toBe(true);
  });
  test('stale interactions are visible to admins', async () => {
    const o = await h.registerUser(); const b = await h.createBusiness(o.a); const l = await h.createListing(o.a, b.id);
    const c = await h.registerUser();
    const it = (await c.a.post('/api/appointments').send({ listingId: l.id, startsAt: h.futureSlot(3, '10:00'), optionIds: [l.serviceOptions[0].id] })).body.data.interaction;
    await h.db.query(`UPDATE interactions SET updated_at = now() - interval '30 hours' WHERE id = $1`, [it.id]);
    expect((await admin.get('/api/admin/stale-interactions')).body.data.items.some((x) => x.id === it.id)).toBe(true);
  });
});
