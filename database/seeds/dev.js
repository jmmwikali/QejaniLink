'use strict';
/**
 * DEMO SEED DATA - 25 fictional customers, 25 fictional businesses, 1 admin and about two months of history
 * (12 Oct - 12 Dec 2026). Content lives in devData.js.
 *
 * DESTRUCTIVE: it replaces every user and all user/platform activity. Universities and categories are kept.
 * Safety: refuses NODE_ENV=production; a non-empty database needs `--reset`; a non-local database also needs
 * SEED_ALLOW_REMOTE=<user@host/dbname>. Everything runs in one transaction and is checked before COMMIT.
 * Deterministic: the same ids and data on every run, so re-running never duplicates anything.
 * No payment or other external APIs are called.
 */
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const config = require('../../server/config/env');
const { BCRYPT_ROUNDS } = require('../../server/services/authService');
const { recalcBusinessRating } = require('../../server/services/reviewService');
const { slugify } = require('../../server/utils/strings');
const { eatToUtc, weekdayOf, timeToMinutes } = require('../../server/utils/time');
const { ADMIN, CUSTOMERS, BUSINESSES } = require('./devData');

const DEV_PASSWORD = '@Hypnos009#';
const UNIVERSITY_SLUG = 'kenyatta-university';
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const START = new Date('2026-10-12T05:00:00Z'); // 08:00 EAT
const PLANNED_END = new Date('2026-12-12T09:00:00Z'); // 12:00 EAT

// ---- safety ------------------------------------------------------------------------------------------------------
function assertSafeTarget(env = process.env) {
  if (env.NODE_ENV === 'production' || env.VERCEL_ENV === 'production') throw new Error('Refusing to run the demo seed in production.');
  if (config.dbDriver === 'pglite') return 'in-process test database';
  const u = new URL(config.databaseUrl);
  const target = `${decodeURIComponent(u.username)}@${u.hostname}${u.pathname}`;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) && !u.searchParams.has('host');
  if (!local && env.SEED_ALLOW_REMOTE !== target) {
    throw new Error(`DATABASE_URL points at a remote database (${target}).\n`
      + 'If this is your development/demo database (NOT production), set SEED_ALLOW_REMOTE to exactly that value and run again.');
  }
  return target;
}

// Children before parents, so ON DELETE RESTRICT foreign keys are respected.
const WIPE_ORDER = ['reports', 'reviews', 'notifications', 'interactions', 'promotions', 'saved_businesses', 'saved_listings',
  'listings', 'businesses', 'announcements', 'admin_audit_logs', 'password_reset_tokens', 'users'];

// ---- helpers -----------------------------------------------------------------------------------------------------
const uid = (key) => {
  const h = crypto.createHash('sha256').update(`qejanilink-demo:${key}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
function random(seed) { // mulberry32
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  next.pick = (arr) => arr[Math.floor(next() * arr.length)];
  next.chance = (p) => next() < p;
  next.weighted = (items, weight) => {
    let r = next() * items.reduce((s, x) => s + weight(x), 0);
    for (const x of items) { r -= weight(x); if (r <= 0) return x; }
    return items[items.length - 1];
  };
  return next;
}
const eatDate = (d) => new Date(d.getTime() + 3 * HOUR).toISOString().slice(0, 10);
const eatHour = (d) => new Date(d.getTime() + 3 * HOUR).getUTCHours();
const add = (d, ms) => new Date(d.getTime() + ms);
/** People mostly act between 07:00 and 22:00 EAT; push night-time moments to the next morning. */
const waking = (d, rnd) => {
  const h = eatHour(d);
  if (h >= 7 && h < 22) return d;
  const day = h >= 22 ? eatDate(add(d, DAY)) : eatDate(d);
  return add(eatToUtc(day, 7 * 60), rnd.int(0, 150) * MIN + rnd.int(0, 59) * 1000);
};
const joinedAt = (mmdd, rnd) => add(eatToUtc(`2026-${mmdd}`, rnd.int(8 * 60, 21 * 60)), rnd.int(0, 59) * 1000);

const REVIEWS = {
  nails: ['My set is solid, no lifting at all so far.', 'She copied the design from my screenshot really well.', 'Neat work and the studio is clean.', 'Loved the art. Took a bit longer than the slot though.', 'Very gentle with my cuticles, will be back.', 'Good value for a student budget.', 'Colour choice is great and she does not rush.', 'Nice nails, but one chip after four days.', 'Booked before a dinner and got so many compliments.', 'Friendly and on time.'],
  hair: ['Neatest lines I have had around campus.', 'No pulling at all, my edges are fine.', 'Fade was sharp. Booking saved me from queuing.', 'Great job, though we started about twenty minutes late.', 'He listened to what I wanted instead of guessing.', 'Braids look so clean, I keep getting asked who did them.', 'Fair price and clean clippers.', 'Decent cut, the beard line could be better.', 'Very patient and the style came out beautifully.', 'Will definitely book again after CATs.'],
  laundry: ['Clothes came back folded and smelling fresh.', 'Picked up on time and returned the next evening.', 'One sock went missing, they found it the following day.', 'Saved me a whole Saturday.', 'Sneakers look almost new.', 'Room was spotless, even the window frames.', 'Good work, delivery was a bit late because of rain.', 'They handled my white shirts carefully.', 'Got my deposit back after the move-out clean.'],
  creative: ['The poster got our club event so much attention.', 'Understood the idea quickly and sent drafts the same day.', 'Photos came out natural, not over-edited.', 'Helped me pose, I am usually awkward on camera.', 'Delivery took an extra day but the quality was worth it.', 'Professional and easy to work with.', 'Logo looks clean on our packaging.', 'Good photos, wish there were a few more angles.'],
  tech: ['Screen looks original and the price was what he quoted.', 'Fixed my charging port in under an hour.', 'Printed and bound my report before the deadline.', 'Queue was long near exams but the work was neat.', 'Honest about what was actually wrong.', 'Colour printing came out clear.', 'Took longer than promised, but it works.'],
  tutoring: ['Finally understand probability distributions.', 'Patient and explains with simple examples.', 'Helped me debug and showed me how to do it myself.', 'Useful session before the CAT.', 'Caught lots of small errors in my draft.', 'Good, but one hour was not enough for the whole topic.'],
  shop: ['Item was exactly as described.', 'Quality is better than I expected for the price.', 'Delivery to my hostel was quick.', 'Size fit well. Seller was helpful.', 'Good product, packaging could be better.', 'Will order from them again.', 'Picked up at the gate, no wahala.', 'Colour was slightly different from what I imagined.', 'Fair prices and replies fast.'],
  food: ['Mandazi were still warm when they arrived.', 'The cake was moist and the message was spelled right.', 'Cupcakes disappeared in minutes.', 'Tasty, delivery came a little after the time I hoped.', 'Great for our study group.', 'Not too sweet, just how I like it.', 'Ordering again for my roommate’s birthday.', 'Fresh and well packed.'],
};
const reviewPool = (cat) => ({ 'Nails & Beauty': 'nails', 'Hair & Braiding': 'hair', 'Laundry & Cleaning': 'laundry', 'Design & Creative': 'creative', 'Tech Repair & Printing': 'tech', 'Tutoring & Academic Support': 'tutoring', 'Food & Snacks': 'food' }[cat] || 'shop');
const MID_REVIEWS = ['It was okay. Nothing wrong, just not exceptional.', 'Decent, but it took longer than I expected.', 'Average experience. Communication could be quicker.', 'Fine for the price, though there is room to improve.', 'Got what I needed, but I had to follow up once.'];
const LOW_REVIEWS = ['Had to follow up several times before it was done.', 'The result was okay but not what we discussed.', 'Waited much longer than expected.'];
const NOTES = {
  APPOINTMENT: ['', '', '', 'I might be five minutes late from class.', 'First time booking, please confirm the location.', 'Coming with a friend, hope that is fine.'],
  SERVICE_REQUEST: ['I am free after 5pm.', 'Needed by Friday if possible.', 'Call me when you are ready.', 'Can you confirm the total before starting?'],
  PRODUCT_ORDER: ['', '', 'I am free after my 4pm class.', 'Please call me first.', 'Is it possible to get it today?'],
};
const TITLE_NOTES = {
  'Birthday cake': ['Message on the cake: Happy 21st Shiko!', 'Message on the cake: Happy birthday Mum.'],
  'Custom printed phone case': ['Phone is a Tecno Spark. I will send the photo on WhatsApp.', 'Samsung A14, I will send the design.'],
};
const HOSTELS = ['Wendani, Sunrise Hostel room 14', 'KM, Delta Hostels block B', 'Kahawa Sukari, Green Court room 7', 'KU Nyayo hostels, block C', 'Wendani, Amani Apartments 2F', 'Kamae, Baraka House room 3'];

/** Existing local uploads can be attached: put files in uploads/demo/<business-slug>/ (cover, logo, or listing-title-slug). */
function localImage(slug, name) {
  if (config.storage.provider !== 'local') return null;
  for (const ext of ['jpg', 'jpeg', 'png', 'webp']) {
    const rel = `demo/${slug}/${name}.${ext}`;
    if (fs.existsSync(path.join(__dirname, '../../uploads', rel))) return `/uploads/${rel}`;
  }
  return null;
}

// ---- dataset builder (pure: no database access) ------------------------------------------------------------------
function buildDataset({ universityId, categories, subcategories, hashes }) {
  const rnd = random(20261012);
  const now = new Date();
  const END = now < PLANNED_END ? add(now, -MIN) : PLANNED_END;
  const clamp = (d) => (d > END ? add(END, -rnd.int(1, 90) * MIN) : d);
  const R = {};
  const push = (t, row) => { (R[t] = R[t] || []).push(row); return row; };
  const catId = (n) => { const id = categories.get(n); if (!id) throw new Error(`Missing category "${n}"`); return id; };
  const subId = (c, n) => { const id = subcategories.get(`${c}/${n}`); if (!id) throw new Error(`Missing subcategory "${c}/${n}"`); return id; };
  let phoneNo = 100;
  const nextPhone = () => `254199${String((phoneNo += 37)).padStart(6, '0')}`;

  const mkUser = (email, name, role, at, phone, perms = []) => push('users', {
    id: uid(`user:${email}`), email, password_hash: hashes[R.users ? R.users.length : 0], full_name: name, phone, role,
    admin_permissions: perms, university_id: universityId, created_at: at, updated_at: at, last_login_at: at,
  });
  const emailFor = (name) => `${slugify(name).replace(/-/g, '.')}@example.com`;
  const admin = mkUser(ADMIN.email, ADMIN.name, 'ADMIN', START, null, ['*']);
  const customers = CUSTOMERS.map(([name, day, activity]) => {
    const u = mkUser(emailFor(name), name, 'CUSTOMER', joinedAt(day, rnd), nextPhone());
    u.created_at = clamp(u.created_at); u.updated_at = u.last_login_at = u.created_at;
    return { user: u, activity };
  });
  const seen = (user, at) => { if (at > user.last_login_at) user.last_login_at = at; };

  const notify = (userId, at, type, title, body, link, interactionId = null) => {
    const old = END - at > 4 * DAY;
    const read = rnd.chance(old ? 0.94 : 0.4) ? add(at, rnd.int(4, 600) * MIN) : null;
    push('notifications', { id: uid(`n:${(R.notifications || []).length}`), user_id: userId, type, title, body, link, interaction_id: interactionId, created_at: at, read_at: read && read <= END ? read : null });
  };
  const audit = (at, action, type, targetId, details) => push('admin_audit_logs', { admin_id: admin.id, action, target_type: type, target_id: String(targetId), details: JSON.stringify(details), ip_address: null, created_at: at });

  // ---- businesses, hours, listings
  const businesses = BUSINESSES.map((b) => {
    const registered = joinedAt(b.joined, rnd) < START ? START : joinedAt(b.joined, rnd);
    const phone = nextPhone();
    const owner = mkUser(emailFor(b.owner), b.owner, 'BUSINESS_OWNER', clamp(registered), phone);
    const slug = slugify(b.name);
    const created = clamp(add(owner.created_at, rnd.int(12, 240) * MIN));
    const row = push('businesses', {
      id: uid(`biz:${slug}`), name: b.name, slug, description: b.desc, category_id: catId(b.cat), subcategory_id: subId(b.cat, b.sub),
      location_text: b.loc, phone, whatsapp: phone, profile_image_url: localImage(slug, 'logo'), cover_image_url: localImage(slug, 'cover'),
      verification_status: b.status, verification_note: b.status === 'REJECTED' ? b.note : null, is_featured: !!b.featured,
      created_by: owner.id, created_at: created, updated_at: created,
    });
    push('business_members', { business_id: row.id, user_id: owner.id, member_role: 'OWNER', created_at: created });
    push('business_universities', { business_id: row.id, university_id: universityId });
    for (let d = 0; d < 7; d++) {
      const off = b.closed.includes(d);
      push('business_hours', { business_id: row.id, weekday: d, is_closed: off, opens_at: off ? null : b.hours[0], closes_at: off ? null : b.hours[1] });
    }
    let listingAt = created;
    const listings = b.listings.map((l) => {
      listingAt = clamp(add(listingAt, rnd.int(6, 50) * MIN));
      const type = l.method === 'PRODUCT_ORDER' ? 'PRODUCT' : 'SERVICE';
      const lr = push('listings', {
        id: uid(`listing:${slug}:${l.title}`), business_id: row.id, title: l.title, description: l.description, category_id: catId(b.cat),
        subcategory_id: subId(b.cat, l.sub || b.sub), listing_type: type, interaction_method: l.method, pricing_type: l.pricing,
        price_min: l.min ?? null, price_max: l.max ?? null, location_text: b.loc, slot_minutes: l.slot || null,
        fulfilment_methods: l.fulfil || [], created_at: listingAt, updated_at: listingAt,
      });
      const img = localImage(slug, slugify(l.title));
      if (img) push('listing_images', { id: uid(`img:${lr.id}`), listing_id: lr.id, url: img, sort_order: 0 });
      const options = (l.options || []).map((o, i) => push('service_options', { id: uid(`opt:${lr.id}:${i}`), listing_id: lr.id, group_name: o.group, name: o.name, price: o.price, allow_quantity: o.qty, sort_order: i }));
      const variants = (l.variants || []).map(([label, size, colour, price, stock], i) => push('product_variants', { id: uid(`var:${lr.id}:${i}`), listing_id: lr.id, label, size, colour, price, stock, sort_order: i }));
      return { row: lr, spec: l, options, variants };
    });

    // verification trail
    if (['VERIFIED', 'PENDING', 'REJECTED'].includes(b.status)) {
      const asked = b.status === 'PENDING' ? clamp(add(END, -rnd.int(10, 60) * HOUR)) : waking(clamp(add(listingAt, rnd.int(12, 70) * HOUR)), rnd);
      const askedAt = asked < listingAt ? clamp(add(listingAt, HOUR)) : asked;
      notify(admin.id, askedAt, 'VERIFICATION_REQUESTED', 'Verification requested', `${b.name} asked to be verified.`, '/admin/businesses?status=PENDING');
      row.updated_at = askedAt;
      if (b.status !== 'PENDING') {
        const at = clamp(waking(add(askedAt, rnd.int(5, 44) * HOUR), rnd));
        const ok = b.status === 'VERIFIED';
        row.updated_at = at;
        audit(at, ok ? 'BUSINESS_VERIFY' : 'BUSINESS_REJECT', 'BUSINESS', row.id, { note: ok ? null : b.note, from: 'PENDING', to: b.status });
        notify(owner.id, at, 'VERIFICATION_DECISION', ok ? 'Business verified' : 'Verification not approved', ok ? `${b.name} is now verified.` : `${b.name}: ${b.note}`, '/dashboard/settings');
        if (b.featured) audit(clamp(add(at, rnd.int(1, 5) * DAY)), 'BUSINESS_FEATURED', 'BUSINESS', row.id, {});
      }
    }
    return { spec: b, row, owner, listings, readyAt: add(listingAt, 2 * HOUR), pool: [], done: 0 };
  });

  // ---- interactions
  const slotTaken = new Map(); // businessId -> [[start,end]] for active bookings
  function findSlot(biz, minutes, after, maxDays) {
    const [open, close] = biz.spec.hours.map(timeToMinutes);
    const options = [];
    for (let d = 0; d <= maxDays; d++) {
      const day = eatDate(add(after, d * DAY));
      if (biz.spec.closed.includes(weekdayOf(day))) continue;
      for (let m = open; m + minutes <= close; m += minutes) {
        const start = eatToUtc(day, m); const end = add(start, minutes * MIN);
        if (start < add(after, 2 * HOUR)) continue;
        if ((slotTaken.get(biz.row.id) || []).some(([s, e]) => start < e && end > s)) continue;
        options.push({ start, end });
      }
    }
    return options.length ? rnd.pick(options) : null;
  }
  const hold = (biz, slot) => { if (!slotTaken.has(biz.row.id)) slotTaken.set(biz.row.id, []); slotTaken.get(biz.row.id).push([slot.start, slot.end]); };

  const LABEL = { APPOINTMENT: 'Appointment request', SERVICE_REQUEST: 'Service request', PRODUCT_ORDER: 'Product order' };
  let seq = 0;
  /** outcome: done | declined | cancelled | pending | accepted | progressed | proposed */
  function interaction(biz, customer, listing, at, outcome) {
    const { row: l, spec } = listing;
    const id = uid(`interaction:${++seq}`);
    const type = spec.method;
    const cu = customer.user;
    const link = `/activity/${id}`; const biz_link = `/dashboard/interactions/${id}`;
    const toCustomer = (t, ty, title, body) => notify(cu.id, t, ty, title, body, link, id);
    const toProvider = (t, ty, title, body) => notify(biz.owner.id, t, ty, title, body, biz_link, id);
    let status = 'PENDING_RESPONSE'; let last = at; let completedAt = null; let total = null;
    const event = (t, actor, side, ev, to, extra = {}) => {
      push('interaction_events', { interaction_id: id, actor_id: actor, actor_side: side, event_type: ev, from_status: ev === 'SUBMITTED' ? null : status, to_status: to, note: extra.note || null, metadata: JSON.stringify(extra.metadata || {}), created_at: t });
      status = to; last = t; seen(side === 'CUSTOMER' ? cu : biz.owner, t);
    };

    let slot = null; let items = []; let requested = null;
    if (type === 'APPOINTMENT') {
      // Finished history must end in the past; open bookings are upcoming.
      const upcoming = ['pending', 'accepted', 'proposed'].includes(outcome);
      slot = findSlot(biz, spec.slot, upcoming ? END : at, upcoming ? 8 : 3);
      if (!slot || (!upcoming && slot.end > add(END, -3 * HOUR))) return;
      requested = slot.start;
      const o = listing.options.length ? rnd.pick(listing.options) : null;
      if (o) items = [{ service_option_id: o.id, label: o.name, quantity: 1, unit_price: o.price }];
      total = o ? o.price : spec.pricing === 'QUOTE' ? null : spec.min;
    } else if (type === 'SERVICE_REQUEST') {
      const chosen = [...listing.options].sort(() => rnd() - 0.5).slice(0, listing.options.some((o) => o.allow_quantity) ? rnd.int(1, Math.min(3, listing.options.length)) : Math.min(1, listing.options.length));
      items = chosen.map((o) => ({ service_option_id: o.id, label: o.name, quantity: o.allow_quantity ? (o.price <= 20 ? rnd.int(10, 60) : rnd.int(1, 4)) : 1, unit_price: o.price }));
      total = items.length ? items.reduce((s, i) => s + i.unit_price * i.quantity, 0) : null;
    } else {
      const v = listing.variants.length ? rnd.pick(listing.variants) : null;
      const quantity = rnd.weighted([1, 2, 3], (q) => [0.75, 0.2, 0.05][q - 1]);
      const price = v && v.price !== null ? v.price : spec.min;
      items = [{ product_variant_id: v ? v.id : null, label: v ? [v.label, v.size, v.colour].filter(Boolean).join(' · ') : l.title, quantity, unit_price: price,
        stock_reserved: !!(v && v.stock !== null && !['declined', 'cancelled'].includes(outcome)) }];
      total = price * quantity;
    }

    const note = type === 'SERVICE_REQUEST' && !items.length ? rnd.pick(['I need this before next week. Please advise on the cost.', 'Can we agree on the details on WhatsApp?', 'Please share your earliest availability.']) : rnd.pick(TITLE_NOTES[l.title] || NOTES[type]);
    const inter = push('interactions', { id, customer_id: cu.id, business_id: biz.row.id, listing_id: l.id, listing_title: l.title, type, status, customer_note: note || null, estimated_total: total, completed_at: null, created_at: at, updated_at: at });
    const fulfilment = type === 'PRODUCT_ORDER' ? rnd.pick(spec.fulfil) : null;
    if (type === 'SERVICE_REQUEST') push('service_request_details', { interaction_id: id, collection_location: rnd.pick(HOSTELS), details: '{}' });
    if (type === 'PRODUCT_ORDER') push('product_orders', { interaction_id: id, fulfilment_method: fulfilment, delivery_location: fulfilment === 'DELIVERY' ? rnd.pick(HOSTELS) : null, contact_phone: cu.phone });
    items.forEach((it, i) => push('interaction_items', { id: uid(`item:${id}:${i}`), interaction_id: id, service_option_id: null, product_variant_id: null, stock_reserved: false, ...it }));

    event(at, cu.id, 'CUSTOMER', 'SUBMITTED', 'PENDING_RESPONSE');
    toCustomer(at, 'INTERACTION_SUBMITTED', `${LABEL[type]} submitted`, `${l.title} — waiting for ${biz.row.name} to respond.`);
    toProvider(at, 'NEW_INTERACTION', `New ${LABEL[type].toLowerCase()}`, `${cu.full_name} — ${l.title}`);

    const cancelByCustomer = (t) => { event(t, cu.id, 'CUSTOMER', 'CANCELLED', 'CANCELLED'); toProvider(t, 'INTERACTION_CANCELLED', 'Customer cancelled', l.title); };
    let reply = waking(add(at, rnd.int(8, 300) * MIN), rnd);
    if (type === 'APPOINTMENT' && reply > add(slot.start, -30 * MIN)) reply = add(at, rnd.int(8, 40) * MIN);
    reply = clamp(reply); if (reply <= at) reply = add(at, MIN);

    if (outcome === 'declined') {
      const why = rnd.pick(['Fully booked that day, sorry.', 'Out of stock at the moment.', 'I will be in class then.', 'We cannot cover that area yet.']
        .filter((x) => type === 'PRODUCT_ORDER' ? !/booked|class/.test(x) : !/stock/.test(x)));
      event(reply, biz.owner.id, 'PROVIDER', 'DECLINED', 'DECLINED', { note: why });
      toCustomer(reply, 'INTERACTION_DECLINED', `${type === 'APPOINTMENT' ? 'Appointment' : type === 'SERVICE_REQUEST' ? 'Service request' : 'Order'} declined`, `${l.title}. Note: ${why}`);
    } else if (outcome === 'cancelled' && rnd.chance(0.55)) {
      cancelByCustomer(reply);
    } else if (outcome !== 'pending') {
      if (type === 'APPOINTMENT' && (outcome === 'proposed' || (outcome === 'done' && rnd.chance(0.08)))) {
        const alt = findSlot(biz, spec.slot, outcome === 'proposed' ? END : add(slot.start, 0), 2);
        if (alt && (outcome === 'proposed' || alt.end < add(END, -HOUR))) {
          slot = alt;
          event(reply, biz.owner.id, 'PROVIDER', 'TIME_PROPOSED', 'TIME_PROPOSED', { metadata: { proposedStartsAt: alt.start.toISOString() } });
          toCustomer(reply, 'TIME_PROPOSED', 'New time proposed', `${biz.row.name} suggested a different time for ${l.title}. Please accept or decline.`);
          if (outcome === 'done') {
            const t = add(reply, rnd.int(5, 45) * MIN);
            event(t, cu.id, 'CUSTOMER', 'PROPOSAL_ACCEPTED', 'CONFIRMED');
            toProvider(t, 'PROPOSAL_ACCEPTED', 'Customer accepted the new time', l.title);
          }
        }
      }
      if (status === 'PENDING_RESPONSE') {
        const to = type === 'APPOINTMENT' ? 'CONFIRMED' : type === 'SERVICE_REQUEST' ? 'ACCEPTED_ARRANGEMENTS_PENDING' : 'ACCEPTED';
        event(reply, biz.owner.id, 'PROVIDER', 'ACCEPTED', to);
        toCustomer(reply, 'INTERACTION_ACCEPTED', type === 'APPOINTMENT' ? 'Appointment accepted' : type === 'SERVICE_REQUEST' ? 'Service request accepted' : 'Order accepted',
          type === 'SERVICE_REQUEST' ? `${biz.row.name} will contact you to agree on price and collection.` : `${l.title} with ${biz.row.name}.`);
      }
      const step = (lo, hi) => { const t = clamp(waking(add(last, rnd.int(lo, hi) * MIN), rnd)); return t > last ? t : add(last, 1000); };
      if (outcome === 'cancelled') {
        cancelByCustomer(add(last, rnd.int(5, 50) * MIN));
      } else if (outcome !== 'accepted' && outcome !== 'proposed') {
        if (type === 'SERVICE_REQUEST') {
          const t = step(30, 420);
          event(t, biz.owner.id, 'PROVIDER', 'CONFIRMED', 'CONFIRMED');
          toCustomer(t, 'INTERACTION_CONFIRMED', 'Arrangements confirmed', `${l.title} is confirmed with ${biz.row.name}.`);
        }
        if (type === 'PRODUCT_ORDER') {
          const t = step(90, 900); const delivery = fulfilment === 'DELIVERY';
          event(t, biz.owner.id, 'PROVIDER', delivery ? 'DISPATCHED' : 'READY_FOR_PICKUP', delivery ? 'DISPATCHED' : 'READY_FOR_PICKUP');
          toCustomer(t, delivery ? 'ORDER_DISPATCHED' : 'ORDER_READY', delivery ? 'Order dispatched' : 'Order ready for pickup', delivery ? `${l.title} is on its way.` : `${l.title} is ready at ${biz.row.name}.`);
        }
        if (outcome === 'done') {
          const t = type === 'APPOINTMENT' ? add(slot.end, rnd.int(5, 45) * MIN) : type === 'SERVICE_REQUEST' ? step(600, 2400) : step(60, 1200);
          event(t, biz.owner.id, 'PROVIDER', 'COMPLETED', 'COMPLETED');
          completedAt = t; biz.done++;
          toCustomer(t, 'INTERACTION_COMPLETED', 'Completed — how did it go?', `${l.title} was marked completed. You can now leave a review.`);
        }
      }
    }
    if (type === 'APPOINTMENT') {
      const active = !['DECLINED', 'CANCELLED'].includes(status);
      if (active) hold(biz, slot);
      push('appointment_details', { interaction_id: id, business_id: biz.row.id, requested_starts_at: requested, starts_at: slot.start, ends_at: slot.end, slot_active: active });
    }
    Object.assign(inter, { status, updated_at: last, completed_at: completedAt });
    biz.pool.push({ inter, listing, customer });
  }

  const eligible = (at) => customers.filter((c) => c.activity > 0 && c.user.created_at < add(at, -20 * MIN));
  const chooseCustomer = (at) => rnd.weighted(eligible(at), (c) => [0, 1, 2.2, 3.5][c.activity]);

  // Closed history, oldest first overall so bookings are taken in a natural order.
  const COUNTS = { popular: [11, 15], steady: [5, 8], light: [2, 3], enquiry: [3, 4], new: [0, 0] };
  const planned = [];
  for (const biz of businesses) {
    const from = biz.readyAt; const until = add(END, -3.5 * DAY);
    if (until - from < 2 * DAY) continue;
    const n = rnd.int(...COUNTS[biz.spec.tier]);
    for (let i = 0; i < n; i++) {
      const at = waking(add(from, (until - from) * Math.pow((i + rnd()) / n, 0.85)), rnd);
      planned.push({ biz, at });
    }
  }
  planned.sort((a, b) => a.at - b.at);
  for (const { biz, at } of planned) {
    if (!eligible(at).length) continue;
    const outcome = biz.spec.tier === 'enquiry' ? rnd.pick(['declined', 'cancelled'])
      : rnd.weighted(['done', 'declined', 'cancelled'], (o) => ({ done: 0.79, declined: 0.09, cancelled: 0.12 })[o]);
    interaction(biz, chooseCustomer(at), rnd.pick(biz.listings), at, outcome);
  }
  // Open items: all recent, so nothing looks abandoned on the day the data ends.
  const open = [['pending', 'Kucha Lounge', 3], ['accepted', 'Kucha Lounge', 20], ['accepted', 'Nali Braids Studio', 26], ['pending', 'Fade Republic', 2], ['proposed', 'Lens ya Mtaa', 8],
    ['progressed', 'SudsUp Laundry', 22], ['pending', 'SudsUp Laundry', 4], ['accepted', 'PrintHub Wendani', 5], ['progressed', "Mama Nia's Bakes", 19], ['pending', "Mama Nia's Bakes", 1],
    ['accepted', 'Pixel Savanna', 30], ['accepted', 'Mtumba Select', 27], ['progressed', 'Chaji Point', 25], ['pending', 'Golden Hour Frames', 7], ['pending', 'Case Kali', 11], ['accepted', 'Glow Cabinet', 9]];
  for (const [outcome, name, hoursAgo] of open) {
    const biz = businesses.find((b) => b.spec.name === name);
    let at = waking(add(END, -hoursAgo * HOUR - rnd.int(0, 50) * MIN), rnd);
    if (at >= add(END, -20 * MIN)) at = add(END, -rnd.int(30, 150) * MIN);
    if (at < biz.readyAt) continue;
    interaction(biz, chooseCustomer(at), rnd.pick(biz.listings), at, outcome);
  }

  // ---- reviews (only on completed work, written after completion)
  const used = new Set();
  for (const biz of businesses) {
    for (const { inter, listing, customer } of biz.pool) {
      if (inter.status !== 'COMPLETED' || !rnd.chance(0.62)) continue;
      const at = waking(add(inter.completed_at, rnd.int(45, 2600) * MIN), rnd);
      if (at > END) continue;
      const rating = rnd.weighted([5, 4, 3, 2], (r) => ({ 5: 0.55, 4: 0.3, 3: 0.11, 2: 0.04 })[r]);
      const pool = (rating <= 2 ? LOW_REVIEWS : rating === 3 ? MID_REVIEWS : REVIEWS[reviewPool(biz.spec.cat)]).filter((t) => !used.has(t)
        && (rating < 5 || !/but|though|could|wish|missing|longer|slightly|late|chip|little/i.test(t))
        && (!/mandazi/i.test(t) || /Mandazi/.test(listing.row.title)) && (!/cake/i.test(t) || /cake/i.test(listing.row.title)) && (!/cupcake/i.test(t) || /Cupcake/.test(listing.row.title))
        && (!/loved the art/i.test(t) || /nail art|press-on/i.test(listing.row.title)) && (!/clothes|sock\b|white shirts/i.test(t) || /Wash|Iron|Basket/.test(listing.row.title)) && (!/whole Saturday/i.test(t) || !/Iron/.test(listing.row.title))
        && (!/size fit/i.test(t) || biz.spec.cat === 'Fashion & Thrift') && (!/sneakers look/i.test(t) || /Sneaker/.test(listing.row.title)) && (!/room was|deposit/i.test(t) || /clean/i.test(listing.row.title) && !/Sneaker/.test(listing.row.title))
        && (!/fade|beard|clippers|cut\b/i.test(t) || /Haircut|dye/i.test(listing.row.title)) && (!/braids|lines|edges/i.test(t) || /braid|Cornrow|twist/i.test(listing.row.title))
        && (!/poster/i.test(t) || /poster/i.test(listing.row.title)) && (!/logo/i.test(t) || /Logo/.test(listing.row.title)) && (!/photos|pose|angles/i.test(t) || /shoot|Portrait|coverage/i.test(listing.row.title))
        && (!/screen|port\b/i.test(t) || /screen|port/i.test(listing.row.title)) && (!/print|report|bound/i.test(t) || /print|Binding/i.test(listing.row.title))
        && (!/probability/i.test(t) || /statistics/i.test(listing.row.title)) && (!/debug/i.test(t) || /programming/i.test(listing.row.title)) && (!/draft/i.test(t) || /Proofreading/.test(listing.row.title)));
      const body = pool.length && rnd.chance(0.85) ? rnd.pick(pool) : '';
      if (body) used.add(body);
      push('reviews', { id: uid(`review:${inter.id}`), interaction_id: inter.id, customer_id: customer.user.id, business_id: biz.row.id, listing_id: listing.row.id, rating, body, created_at: at });
      notify(biz.owner.id, at, 'NEW_REVIEW', `New ${rating}-star review`, inter.listing_title, `/dashboard/interactions/${inter.id}`, inter.id);
      seen(customer.user, at);
    }
  }

  // ---- saves (favourites)
  for (const c of customers) {
    const mine = businesses.filter((b) => b.pool.some((p) => p.customer === c));
    const picks = new Set([...mine].sort(() => rnd() - 0.5).slice(0, rnd.int(0, c.activity)));
    if (rnd.chance(0.7)) picks.add(rnd.pick(businesses));
    for (const b of picks) {
      const base = c.user.created_at > b.readyAt ? c.user.created_at : b.readyAt;
      if (base >= add(END, -HOUR)) continue;
      const at = waking(add(base, rnd() * (END - base) * 0.8), rnd);
      if (at > END) continue;
      push('saved_businesses', { user_id: c.user.id, business_id: b.row.id, created_at: at });
      if (rnd.chance(0.55)) push('saved_listings', { user_id: c.user.id, listing_id: rnd.pick(b.listings).row.id, created_at: add(at, 1000) });
      seen(c.user, at);
    }
  }

  // ---- promotions (price is bookkeeping only; nothing is charged)
  const RATES = { HOME_FEATURED_BUSINESS: 150, HOME_PROMOTED_LISTING: 100, CATEGORY_TOP: 80, SEARCH_BOOST: 60 };
  const promos = [
    ['Kucha Lounge', 'HOME_FEATURED_BUSINESS', null, '11-02', '11-09'], ['SudsUp Laundry', 'CATEGORY_TOP', 'Wash, dry and fold', '11-10', '11-17'],
    ["Mama Nia's Bakes", 'HOME_PROMOTED_LISTING', 'Cupcake box', '11-20', '11-27'], ['Lens ya Mtaa', 'HOME_FEATURED_BUSINESS', null, '12-05', '12-19'],
    ['Nali Braids Studio', 'HOME_PROMOTED_LISTING', 'Knotless braids', '12-07', '12-21'], ['PrintHub Wendani', 'SEARCH_BOOST', 'Document printing', '12-01', '12-20'],
  ];
  for (const [name, placement, title, a, z] of promos) {
    const biz = businesses.find((b) => b.spec.name === name);
    const starts = eatToUtc(`2026-${a}`, 0); const ends = eatToUtc(`2026-${z}`, 0);
    if (starts > END) continue;
    const id = uid(`promo:${name}:${placement}`);
    const created = add(starts, -rnd.int(6, 30) * HOUR);
    push('promotions', { id, business_id: biz.row.id, listing_id: title ? biz.listings.find((l) => l.spec.title === title).row.id : null, placement, starts_at: starts, ends_at: ends,
      status: ends <= END ? 'ENDED' : 'ACTIVE', price_kes: RATES[placement] * Math.ceil((ends - starts) / DAY), note: 'Demo record. No payment taken.', created_by: admin.id, created_at: created });
    const until = ends < END ? ends : END;
    const views = rnd.int(40, 130);
    for (let i = 0; i < views; i++) {
      const at = add(starts, rnd() * (until - starts));
      push('promotion_events', { promotion_id: id, event_type: 'IMPRESSION', created_at: at });
      if (rnd.chance(0.09)) push('promotion_events', { promotion_id: id, event_type: 'CLICK', created_at: add(at, Math.min(until - at, rnd.int(2, 90) * 1000)) });
    }
  }

  // ---- reports, announcements
  const report = (inter, reason, details, status, resolution) => {
    if (!inter) return;
    const at = clamp(waking(add(inter.updated_at, rnd.int(1, 8) * HOUR), rnd));
    const closed = ['RESOLVED', 'DISMISSED'].includes(status);
    const solved = closed ? clamp(waking(add(at, rnd.int(5, 40) * HOUR), rnd)) : null;
    const id = uid(`report:${inter.id}`);
    push('reports', { id, reporter_id: inter.customer_id, target_type: 'INTERACTION', target_id: inter.id, interaction_id: inter.id, reason, details, status, resolution_note: resolution || null, resolved_by: closed ? admin.id : null, resolved_at: solved, created_at: at });
    if (closed) {
      audit(solved, `REPORT_${status}`, 'REPORT', id, { note: resolution });
      notify(inter.customer_id, solved, 'SUPPORT_RESPONSE', 'Update on your report', resolution, '/help');
    }
  };
  const history = R.interactions.filter((i) => i.status === 'DECLINED' && END - i.updated_at > 5 * DAY);
  report(history[0], 'No clear reason for declining', 'I would like to know if I can rebook another day.', 'RESOLVED', 'The provider confirmed they were unavailable that day. You are welcome to choose another slot.');
  report(history[1], 'Slow response', 'It took a while to hear back.', 'DISMISSED', 'The provider replied within the expected window.');
  report([...R.interactions].reverse().find((i) => i.status === 'COMPLETED'), 'Price differed from the listing', 'I was asked for a bit more than the estimate.', 'OPEN');

  [['Welcome to QejaniLink', 'Find student-run services and products around campus.', '/explore', '10-12', '10-31', false],
    ['Exam season: print early', 'Printing and binding queues get long near exams. Send your requests ahead of time.', '/explore', '11-16', '12-18', true],
    ['Run a campus business?', 'List your services and ask for verification from your dashboard.', '/dashboard', '10-20', null, true]]
    .forEach(([title, body, link, a, z, active], i) => push('announcements', { id: uid(`ann:${i}`), title, body, link, is_active: active, starts_at: eatToUtc(`2026-${a}`, 480), ends_at: z ? eatToUtc(`2026-${z}`, 0) : null, sort_order: i, created_at: eatToUtc(`2026-${a}`, 475) < START ? START : eatToUtc(`2026-${a}`, 475) }));

  // everyone signs in again now and then
  for (const u of R.users) {
    const later = waking(add(u.last_login_at, rnd() * (END - u.last_login_at)), rnd);
    if (later <= END) u.last_login_at = later;
  }
  // serial ids should follow time order
  for (const t of ['interaction_events', 'admin_audit_logs', 'promotion_events']) R[t].sort((a, b) => a.created_at - b.created_at);
  R.rates = RATES;
  return { rows: R, end: END };
}

// ---- persistence -------------------------------------------------------------------------------------------------
const INSERT_ORDER = ['users', 'businesses', 'business_members', 'business_universities', 'business_hours', 'listings', 'listing_images', 'service_options', 'product_variants',
  'interactions', 'appointment_details', 'service_request_details', 'product_orders', 'interaction_items', 'interaction_events', 'saved_businesses', 'saved_listings',
  'reviews', 'notifications', 'reports', 'promotions', 'promotion_events', 'announcements', 'admin_audit_logs'];

async function bulkInsert(c, table, rows = []) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    const vals = [];
    const tuples = chunk.map((r) => `(${cols.map((k) => { vals.push(r[k]); return `$${vals.length}`; }).join(',')})`);
    await c.query(`INSERT INTO ${table} (${cols.join(',')}) VALUES ${tuples.join(',')}`, vals);
  }
}

/** Every query must return zero rows. Runs inside the transaction: any hit rolls everything back. */
const CHECKS = {
  'account mix is 25/25/1': `SELECT 1 FROM users HAVING count(*) <> 51 OR count(*) FILTER (WHERE role='CUSTOMER') <> 25 OR count(*) FILTER (WHERE role='BUSINESS_OWNER') <> 25 OR count(*) FILTER (WHERE role='ADMIN') <> 1`,
  'one business per owner': `SELECT u.id FROM users u LEFT JOIN business_members m ON m.user_id=u.id WHERE u.role='BUSINESS_OWNER' GROUP BY u.id HAVING count(m.*) <> 1`,
  'no duplicate phones': `SELECT phone FROM users WHERE phone IS NOT NULL GROUP BY phone HAVING count(*) > 1`,
  'listing after business, business after owner': `SELECT 1 FROM businesses b JOIN users u ON u.id=b.created_by WHERE b.created_at < u.created_at UNION ALL SELECT 1 FROM listings l JOIN businesses b ON b.id=l.business_id WHERE l.created_at < b.created_at`,
  'interaction after customer and listing': `SELECT 1 FROM interactions i JOIN users u ON u.id=i.customer_id JOIN listings l ON l.id=i.listing_id WHERE i.created_at < u.created_at OR i.created_at < l.created_at OR i.business_id <> l.business_id OR i.type <> l.interaction_method OR u.role <> 'CUSTOMER'`,
  'completion after creation': `SELECT 1 FROM interactions WHERE (status='COMPLETED') <> (completed_at IS NOT NULL) OR completed_at < created_at OR updated_at < created_at`,
  'appointment timing': `SELECT 1 FROM appointment_details a JOIN interactions i ON i.id=a.interaction_id WHERE a.business_id <> i.business_id OR a.requested_starts_at < i.created_at OR (i.status='COMPLETED' AND i.completed_at < a.ends_at) OR a.slot_active = (i.status IN ('DECLINED','CANCELLED'))`,
  'no overlapping bookings': `SELECT 1 FROM appointment_details a JOIN appointment_details b ON a.business_id=b.business_id AND a.interaction_id < b.interaction_id AND a.slot_active AND b.slot_active AND a.starts_at < b.ends_at AND b.starts_at < a.ends_at`,
  'totals match items': `SELECT i.id FROM interactions i JOIN interaction_items x ON x.interaction_id=i.id GROUP BY i.id, i.estimated_total HAVING sum(x.unit_price * x.quantity) IS DISTINCT FROM i.estimated_total`,
  'items belong to the listing': `SELECT 1 FROM interaction_items x JOIN interactions i ON i.id=x.interaction_id LEFT JOIN service_options o ON o.id=x.service_option_id LEFT JOIN product_variants v ON v.id=x.product_variant_id WHERE o.listing_id <> i.listing_id OR v.listing_id <> i.listing_id`,
  'event chain matches status': `SELECT i.id FROM interactions i WHERE i.status IS DISTINCT FROM (SELECT to_status FROM interaction_events e WHERE e.interaction_id=i.id ORDER BY e.id DESC LIMIT 1) UNION ALL SELECT interaction_id FROM (SELECT interaction_id, created_at, lag(created_at) OVER w AS prev_at, from_status, lag(to_status) OVER w AS prev_to FROM interaction_events WINDOW w AS (PARTITION BY interaction_id ORDER BY id)) z WHERE created_at < prev_at OR from_status IS DISTINCT FROM prev_to`,
  'reviews only for own completed work': `SELECT 1 FROM reviews r JOIN interactions i ON i.id=r.interaction_id WHERE i.status <> 'COMPLETED' OR r.created_at < i.completed_at OR r.customer_id <> i.customer_id OR r.business_id <> i.business_id`,
  'saves and notifications after the account exists': `SELECT 1 FROM saved_businesses s JOIN users u ON u.id=s.user_id JOIN businesses b ON b.id=s.business_id WHERE s.created_at < u.created_at OR s.created_at < b.created_at UNION ALL SELECT 1 FROM notifications n JOIN users u ON u.id=n.user_id WHERE n.created_at < u.created_at OR n.read_at < n.created_at`,
};
const HISTORY_COLUMNS = { users: ['created_at', 'last_login_at'], businesses: ['created_at', 'updated_at'], listings: ['created_at'], interactions: ['created_at', 'updated_at', 'completed_at'], interaction_events: ['created_at'], reviews: ['created_at'], notifications: ['created_at', 'read_at'], saved_businesses: ['created_at'], saved_listings: ['created_at'], reports: ['created_at', 'resolved_at'], promotions: ['created_at'], promotion_events: ['created_at'], admin_audit_logs: ['created_at'] };

async function verify(c, end) {
  for (const [name, sql] of Object.entries(CHECKS)) {
    if ((await c.query(sql)).rows.length) throw new Error(`Seed verification failed: ${name}. Nothing was changed.`);
  }
  for (const [table, cols] of Object.entries(HISTORY_COLUMNS)) {
    for (const col of cols) {
      const r = await c.query(`SELECT 1 FROM ${table} WHERE ${col} < $1 OR ${col} > $2 LIMIT 1`, [START, end]);
      if (r.rows.length) throw new Error(`Seed verification failed: ${table}.${col} outside the history window. Nothing was changed.`);
    }
  }
}

async function summarise(c) {
  const n = async (sql) => (await c.query(sql)).rows[0].n;
  const out = {};
  for (const t of ['users', 'businesses', 'listings', 'service_options', 'product_variants', 'interactions', 'reviews', 'saved_businesses', 'saved_listings', 'notifications', 'reports', 'promotions', 'promotion_events', 'announcements', 'admin_audit_logs']) out[t] = await n(`SELECT count(*)::int AS n FROM ${t}`);
  for (const r of (await c.query('SELECT role AS k, count(*)::int AS n FROM users GROUP BY role')).rows) out[`users_${r.k}`] = r.n;
  for (const r of (await c.query('SELECT listing_type AS k, count(*)::int AS n FROM listings GROUP BY listing_type')).rows) out[`listings_${r.k}`] = r.n;
  for (const r of (await c.query('SELECT type AS k, count(*)::int AS n FROM interactions GROUP BY type')).rows) out[`interactions_${r.k}`] = r.n;
  for (const r of (await c.query('SELECT status AS k, count(*)::int AS n FROM interactions GROUP BY status')).rows) out[`status_${r.k}`] = r.n;
  const span = async (sql) => (await c.query(sql)).rows[0];
  out.registrations = await span('SELECT min(created_at) AS first, max(created_at) AS last FROM users');
  out.activity = await span('SELECT min(created_at) AS first, max(created_at) AS last FROM (SELECT created_at FROM interaction_events UNION ALL SELECT created_at FROM reviews UNION ALL SELECT created_at FROM saved_businesses UNION ALL SELECT created_at FROM notifications) x');
  return out;
}

async function seedDev(db, { reset = false } = {}) {
  assertSafeTarget();
  const hashes = await Promise.all(Array.from({ length: 1 + CUSTOMERS.length + BUSINESSES.length }, () => bcrypt.hash(DEV_PASSWORD, BCRYPT_ROUNDS)));
  return db.tx(async (c) => {
    const existing = (await c.query('SELECT count(*)::int AS n FROM users')).rows[0].n;
    if (existing && !reset) {
      throw new Error(`The database already has ${existing} user account(s). This seed DELETES all of them and their data.\n`
        + 'Back up anything you need, then run: npm run seed -- --reset');
    }
    const uni = (await c.query('SELECT id FROM universities WHERE slug = $1', [UNIVERSITY_SLUG])).rows[0];
    if (!uni) throw new Error(`University "${UNIVERSITY_SLUG}" not found. Run the reference seed first.`);
    const categories = new Map((await c.query('SELECT id, name FROM categories')).rows.map((r) => [r.name, r.id]));
    const subcategories = new Map((await c.query('SELECT s.id, s.name, c.name AS cat FROM subcategories s JOIN categories c ON c.id = s.category_id')).rows.map((r) => [`${r.cat}/${r.name}`, r.id]));
    const { rows, end } = buildDataset({ universityId: uni.id, categories, subcategories, hashes });

    for (const t of WIPE_ORDER) await c.query(`DELETE FROM ${t}`);
    // Placements ship switched off; the demo promotions are only visible when they are on.
    for (const [placement, rate] of Object.entries(rows.rates)) await c.query('UPDATE promotion_settings SET is_enabled = true, price_per_day = $2 WHERE placement = $1', [placement, rate]);
    for (const t of INSERT_ORDER) await bulkInsert(c, t, rows[t]);
    for (const b of rows.businesses) await recalcBusinessRating(c, b.id);
    await verify(c, end);
    return summarise(c);
  });
}

module.exports = { seedDev, assertSafeTarget, DEV_PASSWORD };
