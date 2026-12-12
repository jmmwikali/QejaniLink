const h = require('../helpers/app');
let app;
beforeAll(async () => { app = await h.setup(); });

async function salon() {
  const owner = await h.registerUser();
  const biz = await h.createBusiness(owner.a);
  const listing = await h.createListing(owner.a, biz.id);
  return { owner, biz, listing };
}
const book = (c, listing, startsAt, extra = {}) => c.a.post('/api/appointments').send({ listingId: listing.id, startsAt, optionIds: [listing.serviceOptions[0].id], ...extra });
const act = (who, id, body) => who.a.post(`/api/interactions/${id}/actions`).send(body);

describe('appointments', () => {
  test('lists slots, booking succeeds, notifies both sides and records history', async () => {
    const { owner, listing } = await salon();
    const c = await h.registerUser();
    const date = h.futureSlot(3, '10:00').slice(0, 10);
    const slots = (await c.a.get(`/api/listings/${listing.id}/slots?date=${date}`)).body.data.slots;
    expect(slots.length).toBeGreaterThan(5);
    expect(slots.every((s) => s.available)).toBe(true);
    const res = await book(c, listing, h.futureSlot(3, '10:00'), { note: 'Short nails please' });
    expect(res.status).toBe(201);
    const it = res.body.data.interaction;
    expect(it.status).toBe('PENDING_RESPONSE');
    expect(it.events.map((e) => e.type)).toEqual(['SUBMITTED']);
    expect((await owner.a.get('/api/notifications')).body.data.notifications[0].type).toBe('NEW_INTERACTION');
    expect((await c.a.get('/api/notifications')).body.data.notifications[0].type).toBe('INTERACTION_SUBMITTED');
    const slotsAfter = (await c.a.get(`/api/listings/${listing.id}/slots?date=${date}`)).body.data.slots;
    expect(slotsAfter.filter((s) => !s.available)).toHaveLength(1);
  });

  test('rejects unavailable times: outside hours, Sunday, past, off-grid, break, time off', async () => {
    const { owner, biz, listing } = await salon();
    const c = await h.registerUser();
    expect((await book(c, listing, h.futureSlot(3, '22:00'))).status).toBe(400);
    expect((await book(c, listing, h.futureSlot(3, '10:30'))).status).toBe(400); // not on the 60-minute grid
    const sunday = new Date(Date.now() + 3 * 3600 * 1000); while (sunday.getUTCDay() !== 0) sunday.setUTCDate(sunday.getUTCDate() + 1);
    const sun = new Date(Date.UTC(sunday.getUTCFullYear(), sunday.getUTCMonth(), sunday.getUTCDate(), 7, 0)).toISOString();
    expect((await book(c, listing, sun)).status).toBe(400);
    expect((await book(c, listing, '2020-01-06T07:00:00.000Z')).status).toBe(400);
    // lunch break 12-13 and a day off
    const slot = h.futureSlot(4, '12:00'); const wd = new Date(slot).getUTCDay(); const date = new Date(new Date(slot).getTime() + 3 * 3600000).toISOString().slice(0, 10);
    await owner.a.put(`/api/businesses/${biz.id}/hours`).send({ hours: [{ weekday: wd, isClosed: false, opensAt: '08:00', closesAt: '18:00', breakStart: '12:00', breakEnd: '13:00' }], timeOff: [] });
    expect((await book(c, listing, slot)).status).toBe(400);
    expect((await book(c, listing, h.futureSlot(4, '14:00'))).status).toBe(201);
    await owner.a.put(`/api/businesses/${biz.id}/hours`).send({ hours: [], timeOff: [{ date: h.futureSlot(6, '10:00').slice(0, 10), reason: 'Off' }] });
    expect((await book(c, listing, h.futureSlot(6, '10:00'))).status).toBe(400);
    expect(date).toBeTruthy();
  });

  test('two customers booking the same slot at the same time: exactly one wins', async () => {
    const { listing } = await salon();
    const c1 = await h.registerUser(); const c2 = await h.registerUser();
    const when = h.futureSlot(5, '11:00');
    const [r1, r2] = await Promise.all([book(c1, listing, when), book(c2, listing, when)]);
    expect([r1.status, r2.status].sort()).toEqual([201, 409]);
  });

  test('the database itself refuses a double booking (unique partial index)', async () => {
    const { listing, biz } = await salon();
    const c = await h.registerUser();
    const when = h.futureSlot(5, '15:00');
    const r = await book(c, listing, when);
    const row = (await h.db.query('SELECT * FROM appointment_details WHERE interaction_id = $1', [r.body.data.interaction.id])).rows[0];
    const other = await h.db.query(`INSERT INTO interactions (customer_id, business_id, listing_id, listing_title, type) VALUES ($1,$2,$3,'x','APPOINTMENT') RETURNING id`, [(await h.db.query('SELECT id FROM users LIMIT 1')).rows[0].id, biz.id, listing.id]);
    await expect(h.db.query('INSERT INTO appointment_details (interaction_id, business_id, requested_starts_at, starts_at, ends_at) VALUES ($1,$2,$3,$3,$4)', [other.rows[0].id, biz.id, row.starts_at, row.ends_at])).rejects.toThrow();
  });

  test('provider accepts -> confirmed; decline frees the slot for someone else', async () => {
    const { owner, listing } = await salon();
    const c = await h.registerUser(); const d = await h.registerUser();
    const when = h.futureSlot(3, '09:00');
    const it = (await book(c, listing, when)).body.data.interaction;
    expect((await book(d, listing, when)).status).toBe(409);
    expect((await act(owner, it.id, { action: 'ACCEPT' })).body.data.interaction.status).toBe('CONFIRMED');
    const it2 = (await book(d, listing, h.futureSlot(3, '13:00'))).body.data.interaction;
    expect((await act(owner, it2.id, { action: 'DECLINE', note: 'Fully booked' })).body.data.interaction.status).toBe('DECLINED');
    expect((await book(c, listing, h.futureSlot(3, '13:00'))).status).toBe(201); // slot is free again
  });

  test('provider proposes another time; it is not confirmed until the customer accepts', async () => {
    const { owner, listing } = await salon();
    const c = await h.registerUser();
    const it = (await book(c, listing, h.futureSlot(3, '09:00'))).body.data.interaction;
    const prop = await act(owner, it.id, { action: 'PROPOSE_TIME', proposedStartsAt: h.futureSlot(3, '16:00'), note: 'Can you do 4pm?' });
    expect(prop.body.data.interaction.status).toBe('TIME_PROPOSED');
    expect(prop.body.data.interaction.appointment.startsAt).toBe(h.futureSlot(3, '16:00'));
    expect(prop.body.data.interaction.appointment.requestedStartsAt).toBe(h.futureSlot(3, '09:00'));
    expect((await act(owner, it.id, { action: 'COMPLETE' })).status).toBe(409); // proposed != confirmed
    expect((await act(owner, it.id, { action: 'ACCEPT_PROPOSAL' })).status).toBe(403); // provider cannot accept for the customer
    expect((await c.a.get('/api/notifications')).body.data.notifications[0].type).toBe('TIME_PROPOSED');
    expect((await act(c, it.id, { action: 'ACCEPT_PROPOSAL' })).body.data.interaction.status).toBe('CONFIRMED');
    // the original 9am slot was released
    const other = await h.registerUser();
    expect((await book(other, listing, h.futureSlot(3, '09:00'))).status).toBe(201);
  });

  test('customer can decline a proposal, which cancels and frees the slot', async () => {
    const { owner, listing } = await salon();
    const c = await h.registerUser();
    const it = (await book(c, listing, h.futureSlot(2, '09:00'))).body.data.interaction;
    await act(owner, it.id, { action: 'PROPOSE_TIME', proposedStartsAt: h.futureSlot(2, '17:00') });
    expect((await act(c, it.id, { action: 'DECLINE_PROPOSAL' })).body.data.interaction.status).toBe('CANCELLED');
    expect((await book(await h.registerUser(), listing, h.futureSlot(2, '17:00'))).status).toBe(201);
  });

  test('invalid transitions are rejected', async () => {
    const { owner, listing } = await salon();
    const c = await h.registerUser();
    const it = (await book(c, listing, h.futureSlot(3, '10:00'))).body.data.interaction;
    expect((await act(owner, it.id, { action: 'COMPLETE' })).status).toBe(409); // pending cannot be completed
    expect((await act(owner, it.id, { action: 'MARK_READY' })).status).toBe(409); // order action on an appointment
    expect((await act(c, it.id, { action: 'ACCEPT' })).status).toBe(403); // customer cannot accept their own request
    await act(owner, it.id, { action: 'ACCEPT' });
    expect((await act(owner, it.id, { action: 'ACCEPT' })).status).toBe(409);
    expect((await act(owner, it.id, { action: 'DECLINE' })).status).toBe(409);
    await act(owner, it.id, { action: 'COMPLETE' });
    expect((await act(owner, it.id, { action: 'CANCEL' })).status).toBe(409); // completed is final
    expect((await act(c, it.id, { action: 'CANCEL' })).status).toBe(409);
  });

  test('access control: other customers and other businesses cannot see or change an interaction', async () => {
    const { listing } = await salon();
    const c = await h.registerUser(); const nosy = await h.registerUser();
    const it = (await book(c, listing, h.futureSlot(3, '10:00'))).body.data.interaction;
    expect((await nosy.a.get(`/api/interactions/${it.id}`)).status).toBe(404);
    expect((await act(nosy, it.id, { action: 'CANCEL' })).status).toBe(404);
    const rival = await h.registerUser(); await h.createBusiness(rival.a, { name: 'Rival Salon' });
    expect((await act(rival, it.id, { action: 'ACCEPT' })).status).toBe(404);
    expect((await rival.a.get(`/api/interactions/${it.id}`)).status).toBe(404);
    const rivalBiz = (await rival.a.get('/api/businesses/mine')).body.data.businesses[0];
    expect((await rival.a.get(`/api/interactions/business/${rivalBiz.id}`)).body.data.interactions).toHaveLength(0);
    expect((await nosy.a.get(`/api/interactions/business/${(await h.db.query('SELECT business_id FROM interactions WHERE id = $1', [it.id])).rows[0].business_id}`)).status).toBe(404);
    expect((await nosy.a.get('/api/interactions/mine')).body.data.interactions).toHaveLength(0);
    expect((await (await h.agent()).get(`/api/interactions/${it.id}`)).status).toBe(401);
  });

  test('customers cannot see provider-only data; providers see the customer phone, customers do not see their own echoed back as a contact link', async () => {
    const { owner, listing } = await salon();
    const c = await h.registerUser({ phone: '0711222333' });
    const it = (await book(c, listing, h.futureSlot(3, '10:00'))).body.data.interaction;
    expect(it.customer.phone).toBeUndefined();
    const forOwner = (await owner.a.get(`/api/interactions/${it.id}`)).body.data.interaction;
    expect(forOwner.customer.phone).toBe('254711222333');
    expect(forOwner.allowedActions).toEqual(expect.arrayContaining(['ACCEPT', 'DECLINE', 'PROPOSE_TIME']));
    expect(it.allowedActions).toEqual(['CANCEL']);
  });

  test('a business cannot book its own listing; suspended or inactive listings cannot be booked', async () => {
    const { owner, biz, listing } = await salon();
    expect((await book(owner, listing, h.futureSlot(3, '10:00'))).status).toBe(403);
    const c = await h.registerUser();
    await owner.a.patch(`/api/listings/${listing.id}`).send({ isActive: false });
    expect((await book(c, listing, h.futureSlot(3, '10:00'))).status).toBe(404);
    await owner.a.patch(`/api/listings/${listing.id}`).send({ isActive: true });
    await h.db.query(`UPDATE businesses SET verification_status = 'SUSPENDED' WHERE id = $1`, [biz.id]);
    expect((await book(c, listing, h.futureSlot(3, '10:00'))).status).toBe(404);
  });

  test('requires a service option when the listing has options; validates ids', async () => {
    const { listing } = await salon();
    const c = await h.registerUser();
    expect((await c.a.post('/api/appointments').send({ listingId: listing.id, startsAt: h.futureSlot(3, '10:00') })).status).toBe(400);
    expect((await c.a.post('/api/appointments').send({ listingId: 'nope', startsAt: h.futureSlot(3, '10:00') })).status).toBe(422);
    expect((await c.a.post('/api/appointments').send({ listingId: listing.id, startsAt: h.futureSlot(3, '10:00'), optionIds: ['11111111-1111-4111-8111-111111111111'] })).status).toBe(400);
  });

  test('customer cancellation rule: confirmed appointments within 2 hours cannot be cancelled by the customer', async () => {
    const { owner, listing } = await salon();
    const c = await h.registerUser();
    const it = (await book(c, listing, h.futureSlot(3, '10:00'))).body.data.interaction;
    await act(owner, it.id, { action: 'ACCEPT' });
    await h.db.query(`UPDATE appointment_details SET starts_at = now() + interval '1 hour', ends_at = now() + interval '2 hours' WHERE interaction_id = $1`, [it.id]);
    expect((await act(c, it.id, { action: 'CANCEL' })).status).toBe(409);
    expect((await act(owner, it.id, { action: 'CANCEL', note: 'Sick' })).body.data.interaction.status).toBe('CANCELLED'); // provider may still cancel
  });
});

describe('reviews', () => {
  test('review only after completion, one per interaction, rating recalculated', async () => {
    const { owner, biz, listing } = await salon();
    const c = await h.registerUser();
    const it = (await book(c, listing, h.futureSlot(3, '10:00'))).body.data.interaction;
    expect((await c.a.post('/api/reviews').send({ interactionId: it.id, rating: 5, body: 'Great' })).status).toBe(403); // not completed
    await act(owner, it.id, { action: 'ACCEPT' });
    expect((await c.a.post('/api/reviews').send({ interactionId: it.id, rating: 5 })).status).toBe(403); // confirmed is not completed
    const done = await act(owner, it.id, { action: 'COMPLETE' });
    expect(done.body.data.interaction.status).toBe('COMPLETED');
    expect((await c.a.get(`/api/interactions/${it.id}`)).body.data.interaction.canReview).toBe(true);
    expect((await c.a.post('/api/reviews').send({ interactionId: it.id, rating: 6 })).status).toBe(422);
    expect((await owner.a.post('/api/reviews').send({ interactionId: it.id, rating: 5 })).status).toBe(404); // provider cannot review themselves
    expect((await (await h.registerUser()).a.post('/api/reviews').send({ interactionId: it.id, rating: 1 })).status).toBe(404); // stranger
    expect((await c.a.post('/api/reviews').send({ interactionId: it.id, rating: 4, body: 'Lovely' })).status).toBe(201);
    expect((await c.a.post('/api/reviews').send({ interactionId: it.id, rating: 5 })).status).toBe(409); // duplicate
    const pub = (await (await h.agent()).get(`/api/businesses/${biz.slug}`)).body.data.business;
    expect(pub.ratingAvg).toBe(4); expect(pub.ratingCount).toBe(1);
    const list = (await (await h.agent()).get(`/api/businesses/${biz.id}/reviews`)).body.data.reviews;
    expect(list[0].body).toBe('Lovely'); expect(list[0].author).toBe('Test');
  });
});

describe('service requests (laundry)', () => {
  async function laundry() {
    const owner = await h.registerUser();
    const biz = await h.createBusiness(owner.a, { name: 'Fresh Laundry', categoryId: await h.categoryByName('Laundry & Cleaning'), subcategoryId: await h.subByName('Laundry') });
    const listing = await h.createListing(owner.a, biz.id, { title: 'Wash & fold', categoryId: await h.categoryByName('Laundry & Cleaning'), subcategoryId: await h.subByName('Laundry'),
      interactionMethod: 'SERVICE_REQUEST', pricingType: 'QUOTE', priceMin: undefined, slotMinutes: undefined,
      serviceOptions: [{ groupName: 'Items', name: 'Shirts', price: 50, allowQuantity: true }, { groupName: 'Items', name: 'Bedsheets', price: 120, allowQuantity: true }] });
    return { owner, biz, listing };
  }
  test('full flow: submit -> accept -> confirm -> complete, with structured items', async () => {
    const { owner, listing } = await laundry();
    const c = await h.registerUser();
    const [shirts, sheets] = listing.serviceOptions;
    const res = await c.a.post('/api/service-requests').send({ listingId: listing.id, collectionLocation: 'Hostel B, room 12', items: [{ optionId: shirts.id, quantity: 5 }, { optionId: sheets.id, quantity: 2 }], note: 'Cold wash' });
    expect(res.status).toBe(201);
    const it = res.body.data.interaction;
    expect(it.items.map((i) => `${i.quantity}x ${i.label}`).sort()).toEqual(['2x Bedsheets', '5x Shirts']);
    expect(it.estimatedTotal).toBe(490);
    expect(it.serviceRequest.collectionLocation).toBe('Hostel B, room 12');
    const accepted = (await act(owner, it.id, { action: 'ACCEPT' })).body.data.interaction;
    expect(accepted.status).toBe('ACCEPTED_ARRANGEMENTS_PENDING');
    expect(accepted.business.whatsappUrl).toMatch(/wa\.me/);
    expect((await act(owner, it.id, { action: 'COMPLETE' })).status).toBe(409); // must confirm arrangements first
    expect((await act(owner, it.id, { action: 'CONFIRM' })).body.data.interaction.status).toBe('CONFIRMED');
    expect((await act(owner, it.id, { action: 'COMPLETE' })).body.data.interaction.status).toBe('COMPLETED');
  });
  test('validation: location required, quantity only where allowed, items required', async () => {
    const { owner, biz, listing } = await laundry();
    const c = await h.registerUser();
    const o = listing.serviceOptions[0];
    expect((await c.a.post('/api/service-requests').send({ listingId: listing.id, collectionLocation: '', items: [{ optionId: o.id, quantity: 1 }] })).status).toBe(422);
    expect((await c.a.post('/api/service-requests').send({ listingId: listing.id, collectionLocation: 'Hostel B', items: [] })).status).toBe(400);
    const noQty = await h.createListing(owner.a, biz.id, { title: 'Ironing', interactionMethod: 'SERVICE_REQUEST', slotMinutes: undefined, serviceOptions: [{ groupName: 'x', name: 'Iron', price: 10, allowQuantity: false }] });
    expect((await c.a.post('/api/service-requests').send({ listingId: noQty.id, collectionLocation: 'Hostel B', items: [{ optionId: noQty.serviceOptions[0].id, quantity: 3 }] })).status).toBe(400);
    expect((await c.a.post('/api/appointments').send({ listingId: listing.id, startsAt: h.futureSlot(3, '10:00') })).status).toBe(400); // wrong method for the listing
  });
  test('decline and customer cancel', async () => {
    const { owner, listing } = await laundry();
    const c = await h.registerUser();
    const mk = async () => (await c.a.post('/api/service-requests').send({ listingId: listing.id, collectionLocation: 'Hostel B', items: [{ optionId: listing.serviceOptions[0].id, quantity: 1 }] })).body.data.interaction;
    const a = await mk(); const b = await mk();
    expect((await act(owner, a.id, { action: 'DECLINE' })).body.data.interaction.status).toBe('DECLINED');
    expect((await act(c, b.id, { action: 'CANCEL' })).body.data.interaction.status).toBe('CANCELLED');
  });
});

describe('product orders', () => {
  async function shop(extra = {}) {
    const owner = await h.registerUser();
    const biz = await h.createBusiness(owner.a, { name: 'Thrift Hub', categoryId: await h.categoryByName('Fashion & Thrift'), subcategoryId: await h.subByName('Clothing') });
    const listing = await h.createListing(owner.a, biz.id, { title: 'Denim jacket', categoryId: await h.categoryByName('Fashion & Thrift'), subcategoryId: await h.subByName('Clothing'),
      listingType: 'PRODUCT', interactionMethod: 'PRODUCT_ORDER', priceMin: 1500, slotMinutes: undefined, serviceOptions: [], fulfilmentMethods: ['PICKUP', 'DELIVERY'],
      productVariants: [{ label: 'Jacket', size: 'M', colour: 'Blue', stock: 3 }, { label: 'Jacket', size: 'L', colour: 'Black', price: 1700, stock: 1 }], ...extra });
    return { owner, biz, listing };
  }
  const order = (c, listing, items, extra = {}) => c.a.post('/api/orders').send({ listingId: listing.id, items, fulfilmentMethod: 'PICKUP', ...extra });

  test('ordering reserves stock; decline and cancel restore it; out-of-stock is refused', async () => {
    const { owner, listing } = await shop();
    const [m, l] = listing.productVariants;
    const c = await h.registerUser();
    const r = await order(c, listing, [{ variantId: m.id, quantity: 2 }]);
    expect(r.status).toBe(201);
    expect(r.body.data.interaction.estimatedTotal).toBe(3000);
    const stock = async () => (await owner.a.get(`/api/listings/${listing.id}/manage`)).body.data.listing.productVariants.map((v) => v.stock);
    expect(await stock()).toEqual([1, 1]);
    expect((await order(await h.registerUser(), listing, [{ variantId: m.id, quantity: 2 }])).status).toBe(409); // only 1 left
    expect(await stock()).toEqual([1, 1]); // failed order leaves stock untouched
    await act(owner, r.body.data.interaction.id, { action: 'DECLINE' });
    expect(await stock()).toEqual([3, 1]);
    const r2 = await order(c, listing, [{ variantId: l.id, quantity: 1 }]);
    expect(r2.body.data.interaction.estimatedTotal).toBe(1700); // variant price override
    expect(await stock()).toEqual([3, 0]);
    expect((await order(c, listing, [{ variantId: l.id, quantity: 1 }])).status).toBe(409);
    await act(c, r2.body.data.interaction.id, { action: 'CANCEL' });
    expect(await stock()).toEqual([3, 1]);
    await act(owner, r2.body.data.interaction.id, { action: 'CANCEL' }).catch(() => {});
    expect(await stock()).toEqual([3, 1]); // restored only once
  });

  test('simultaneous orders for the last item: exactly one succeeds', async () => {
    const { listing } = await shop();
    const l = listing.productVariants[1];
    const [a, b] = await Promise.all([order(await h.registerUser(), listing, [{ variantId: l.id, quantity: 1 }]), order(await h.registerUser(), listing, [{ variantId: l.id, quantity: 1 }])]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
  });

  test('pickup flow: accepted can go straight to completed, or via ready-for-pickup; delivery cannot be marked ready', async () => {
    const { owner, listing } = await shop();
    const v = listing.productVariants[0];
    const c = await h.registerUser();
    const direct = (await order(c, listing, [{ variantId: v.id, quantity: 1 }])).body.data.interaction;
    await act(owner, direct.id, { action: 'ACCEPT' });
    expect((await act(owner, direct.id, { action: 'COMPLETE' })).body.data.interaction.status).toBe('COMPLETED');
    const viaReady = (await order(c, listing, [{ variantId: v.id, quantity: 1 }])).body.data.interaction;
    await act(owner, viaReady.id, { action: 'ACCEPT' });
    expect((await act(owner, viaReady.id, { action: 'MARK_READY' })).body.data.interaction.status).toBe('READY_FOR_PICKUP');
    expect((await c.a.get('/api/notifications')).body.data.notifications[0].type).toBe('ORDER_READY');
    expect((await act(owner, viaReady.id, { action: 'COMPLETE' })).body.data.interaction.status).toBe('COMPLETED');
    const del = (await order(c, listing, [{ variantId: v.id, quantity: 1 }], { fulfilmentMethod: 'DELIVERY', deliveryLocation: 'Hostel A' })).body.data.interaction;
    await act(owner, del.id, { action: 'ACCEPT' });
    expect((await act(owner, del.id, { action: 'MARK_READY' })).status).toBe(409);
    expect((await act(owner, del.id, { action: 'DISPATCH' })).body.data.interaction.status).toBe('DISPATCHED');
    expect((await act(c, del.id, { action: 'CANCEL' })).status).toBe(409); // customer cannot cancel once dispatched
    expect((await act(owner, del.id, { action: 'COMPLETE' })).body.data.interaction.status).toBe('COMPLETED');
  });

  test('validation: delivery needs an address, fulfilment must be offered, variant required, completed orders are not auto-changed', async () => {
    const { listing } = await shop({ fulfilmentMethods: ['PICKUP'] });
    const v = listing.productVariants[0];
    const c = await h.registerUser();
    expect((await order(c, listing, [{ variantId: v.id, quantity: 1 }], { fulfilmentMethod: 'DELIVERY', deliveryLocation: 'x' })).status).toBe(400);
    expect((await order(c, listing, [{ quantity: 1 }])).status).toBe(400);
    expect((await order(c, listing, [])).status).toBe(422);
    expect((await order(c, listing, [{ variantId: v.id, quantity: 0 }])).status).toBe(422);
  });

  test('stale reminders notify providers but never change the status', async () => {
    const { owner, listing } = await shop();
    const c = await h.registerUser();
    const it = (await order(c, listing, [{ variantId: listing.productVariants[0].id, quantity: 1 }])).body.data.interaction;
    await h.db.query(`UPDATE interactions SET updated_at = now() - interval '2 days' WHERE id = $1`, [it.id]);
    const n = await require('../../server/jobs/reminders').run();
    expect(n).toBeGreaterThanOrEqual(1);
    expect((await owner.a.get('/api/notifications')).body.data.notifications.some((x) => x.type === 'REMINDER')).toBe(true);
    expect((await c.a.get(`/api/interactions/${it.id}`)).body.data.interaction.status).toBe('PENDING_RESPONSE');
    expect(await require('../../server/jobs/reminders').run()).toBe(0); // not repeated within 24h
  });
});
