'use strict';
/**
 * Shared interaction engine for APPOINTMENT, SERVICE_REQUEST and PRODUCT_ORDER.
 * All workflow rules live in TRANSITIONS below; controllers never mutate status directly.
 */
const db = require('../config/db');
const { notFound, forbidden, badRequest, conflict } = require('../utils/http');
const { whatsappLink, telLink } = require('../utils/strings');
const { assertSlotAvailable } = require('./availabilityService');
const { notify, notifyBusiness } = require('./notificationService');

const ACTIVE_STATUSES = ['PENDING_RESPONSE', 'TIME_PROPOSED', 'ACCEPTED_ARRANGEMENTS_PENDING', 'CONFIRMED', 'ACCEPTED', 'READY_FOR_PICKUP', 'DISPATCHED'];
const CLOSED_STATUSES = ['COMPLETED', 'DECLINED', 'CANCELLED'];
const CUSTOMER_CANCEL_BEFORE_MS = 2 * 3600 * 1000; // confirmed appointments: no customer cancellation within 2h of start

// side: who may perform the action. 'BOTH' = customer or provider.
const TRANSITIONS = {
  APPOINTMENT: {
    PENDING_RESPONSE: {
      ACCEPT: { to: 'CONFIRMED', side: 'PROVIDER' }, DECLINE: { to: 'DECLINED', side: 'PROVIDER' },
      PROPOSE_TIME: { to: 'TIME_PROPOSED', side: 'PROVIDER' }, CANCEL: { to: 'CANCELLED', side: 'CUSTOMER' },
    },
    TIME_PROPOSED: {
      ACCEPT_PROPOSAL: { to: 'CONFIRMED', side: 'CUSTOMER' }, DECLINE_PROPOSAL: { to: 'CANCELLED', side: 'CUSTOMER' },
      PROPOSE_TIME: { to: 'TIME_PROPOSED', side: 'PROVIDER' }, CANCEL: { to: 'CANCELLED', side: 'BOTH' },
    },
    CONFIRMED: { COMPLETE: { to: 'COMPLETED', side: 'PROVIDER' }, CANCEL: { to: 'CANCELLED', side: 'BOTH' } },
  },
  SERVICE_REQUEST: {
    PENDING_RESPONSE: { ACCEPT: { to: 'ACCEPTED_ARRANGEMENTS_PENDING', side: 'PROVIDER' }, DECLINE: { to: 'DECLINED', side: 'PROVIDER' }, CANCEL: { to: 'CANCELLED', side: 'CUSTOMER' } },
    ACCEPTED_ARRANGEMENTS_PENDING: { CONFIRM: { to: 'CONFIRMED', side: 'PROVIDER' }, CANCEL: { to: 'CANCELLED', side: 'BOTH' } },
    CONFIRMED: { COMPLETE: { to: 'COMPLETED', side: 'PROVIDER' }, CANCEL: { to: 'CANCELLED', side: 'BOTH' } },
  },
  PRODUCT_ORDER: {
    PENDING_RESPONSE: { ACCEPT: { to: 'ACCEPTED', side: 'PROVIDER' }, DECLINE: { to: 'DECLINED', side: 'PROVIDER' }, CANCEL: { to: 'CANCELLED', side: 'CUSTOMER' } },
    ACCEPTED: {
      MARK_READY: { to: 'READY_FOR_PICKUP', side: 'PROVIDER', needs: 'PICKUP' }, DISPATCH: { to: 'DISPATCHED', side: 'PROVIDER', needs: 'DELIVERY' },
      COMPLETE: { to: 'COMPLETED', side: 'PROVIDER' }, CANCEL: { to: 'CANCELLED', side: 'BOTH' },
    },
    READY_FOR_PICKUP: { COMPLETE: { to: 'COMPLETED', side: 'PROVIDER' }, CANCEL: { to: 'CANCELLED', side: 'BOTH' } },
    DISPATCHED: { COMPLETE: { to: 'COMPLETED', side: 'PROVIDER' } },
  },
};

const EVENT_LABEL = {
  ACCEPT: 'ACCEPTED', DECLINE: 'DECLINED', CANCEL: 'CANCELLED', COMPLETE: 'COMPLETED', PROPOSE_TIME: 'TIME_PROPOSED',
  ACCEPT_PROPOSAL: 'PROPOSAL_ACCEPTED', DECLINE_PROPOSAL: 'PROPOSAL_DECLINED', CONFIRM: 'CONFIRMED', MARK_READY: 'READY_FOR_PICKUP', DISPATCH: 'DISPATCHED',
};

// ---------------------------------------------------------------------------------------------------------------------
async function loadListingForBooking(c, listingId, method, user) {
  const { rows } = await c.query(
    `SELECT l.id, l.business_id, l.title, l.interaction_method, l.slot_minutes, l.fulfilment_methods, l.pricing_type, l.price_min, l.is_active, l.moderation_status, l.deleted_at,
            b.name AS business_name, b.verification_status, b.deleted_at AS business_deleted
       FROM listings l JOIN businesses b ON b.id = l.business_id WHERE l.id = $1`, [listingId]);
  const l = rows[0];
  if (!l || l.deleted_at || l.business_deleted || !l.is_active || l.moderation_status !== 'APPROVED' || l.verification_status === 'SUSPENDED') throw notFound('This listing is not available');
  if (l.interaction_method !== method) throw badRequest(`This listing does not accept ${method.toLowerCase().replace('_', ' ')}s`);
  const own = await c.query('SELECT 1 FROM business_members WHERE business_id = $1 AND user_id = $2', [l.business_id, user.id]);
  if (own.rowCount) throw forbidden('You cannot book your own business');
  return l;
}

async function insertInteraction(c, user, listing, type, { note, estimatedTotal }) {
  const { rows } = await c.query(
    `INSERT INTO interactions (customer_id, business_id, listing_id, listing_title, type, customer_note, estimated_total) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [user.id, listing.business_id, listing.id, listing.title, type, note || null, estimatedTotal ?? null]);
  return rows[0].id;
}
async function addEvent(c, interactionId, { actorId = null, side, type, from = null, to = null, note = null, metadata = {} }) {
  await c.query(
    `INSERT INTO interaction_events (interaction_id, actor_id, actor_side, event_type, from_status, to_status, note, metadata) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [interactionId, actorId, side, type, from, to, note, JSON.stringify(metadata)]);
}
async function afterSubmit(c, user, listing, id, kindLabel) {
  await addEvent(c, id, { actorId: user.id, side: 'CUSTOMER', type: 'SUBMITTED', to: 'PENDING_RESPONSE' });
  await notify(c, { userId: user.id, type: 'INTERACTION_SUBMITTED', title: `${kindLabel} submitted`, body: `${listing.title} — waiting for ${listing.business_name} to respond.`, link: `/activity/${id}`, interactionId: id });
  await notifyBusiness(c, listing.business_id, { type: 'NEW_INTERACTION', title: `New ${kindLabel.toLowerCase()}`, body: `${user.full_name} — ${listing.title}`, link: `/dashboard/interactions/${id}`, interactionId: id });
}

async function createAppointment(user, { listingId, startsAt, optionIds, note }) {
  const id = await db.tx(async (c) => {
    const listing = await loadListingForBooking(c, listingId, 'APPOINTMENT', user);
    const opts = (await c.query('SELECT id, name, price FROM service_options WHERE listing_id = $1', [listingId])).rows;
    const chosen = [...new Set(optionIds)].map((oid) => opts.find((o) => o.id === oid) || (() => { throw badRequest('One of the selected options is no longer available'); })());
    if (opts.length && !chosen.length) throw badRequest('Choose a service option');
    // Re-validate availability inside the transaction. The unique partial index is the final guard against races.
    const slot = await assertSlotAvailable(c, listing.business_id, listing.slot_minutes, startsAt);
    let total = chosen.reduce((s, o) => s + (o.price === null ? 0 : Number(o.price)), 0);
    if (!chosen.length && listing.pricing_type !== 'QUOTE' && listing.price_min !== null) total = Number(listing.price_min);
    const interactionId = await insertInteraction(c, user, listing, 'APPOINTMENT', { note, estimatedTotal: listing.pricing_type === 'QUOTE' ? null : total });
    await c.query(`INSERT INTO appointment_details (interaction_id, business_id, requested_starts_at, starts_at, ends_at) VALUES ($1,$2,$3,$3,$4)`, [interactionId, listing.business_id, slot.start, slot.end]);
    for (const o of chosen) await c.query('INSERT INTO interaction_items (interaction_id, service_option_id, label, quantity, unit_price) VALUES ($1,$2,$3,1,$4)', [interactionId, o.id, o.name, o.price]);
    await afterSubmit(c, user, listing, interactionId, 'Appointment request');
    return interactionId;
  });
  return getForUser(user, id);
}

async function createServiceRequest(user, { listingId, collectionLocation, items, details, note }) {
  const id = await db.tx(async (c) => {
    const listing = await loadListingForBooking(c, listingId, 'SERVICE_REQUEST', user);
    const opts = (await c.query('SELECT id, name, price, allow_quantity FROM service_options WHERE listing_id = $1', [listingId])).rows;
    if (opts.length && !items.length) throw badRequest('Select at least one service item');
    if (!opts.length && !note && !Object.keys(details).length) throw badRequest('Describe what you need');
    const merged = new Map();
    for (const it of items) merged.set(it.optionId, (merged.get(it.optionId) || 0) + it.quantity);
    let total = 0; let priced = true;
    const lines = [...merged].map(([oid, qty]) => {
      const o = opts.find((x) => x.id === oid);
      if (!o) throw badRequest('One of the selected items is no longer available');
      if (qty > 1 && !o.allow_quantity) throw badRequest(`${o.name} does not accept a quantity`);
      if (o.price === null) priced = false; else total += Number(o.price) * qty;
      return { o, qty };
    });
    const interactionId = await insertInteraction(c, user, listing, 'SERVICE_REQUEST', { note, estimatedTotal: priced && lines.length ? total : null });
    await c.query('INSERT INTO service_request_details (interaction_id, collection_location, details) VALUES ($1,$2,$3)', [interactionId, collectionLocation, JSON.stringify(details)]);
    for (const { o, qty } of lines) await c.query('INSERT INTO interaction_items (interaction_id, service_option_id, label, quantity, unit_price) VALUES ($1,$2,$3,$4,$5)', [interactionId, o.id, o.name, qty, o.price]);
    await afterSubmit(c, user, listing, interactionId, 'Service request');
    return interactionId;
  });
  return getForUser(user, id);
}

async function createOrder(user, { listingId, items, fulfilmentMethod, deliveryLocation, contactPhone, note }) {
  const id = await db.tx(async (c) => {
    const listing = await loadListingForBooking(c, listingId, 'PRODUCT_ORDER', user);
    if (!listing.fulfilment_methods.includes(fulfilmentMethod)) throw badRequest(`This seller does not offer ${fulfilmentMethod.toLowerCase()}`);
    if (fulfilmentMethod === 'DELIVERY' && !deliveryLocation) throw badRequest('Enter a delivery location');
    const variants = (await c.query('SELECT id, label, size, colour, price, stock FROM product_variants WHERE listing_id = $1', [listingId])).rows;
    if (variants.length && items.some((i) => !i.variantId)) throw badRequest('Choose a variant for every item');
    if (!variants.length && items.length !== 1) throw badRequest('This product has a single option');
    const merged = new Map();
    for (const it of items) { const key = it.variantId || 'single'; merged.set(key, (merged.get(key) || 0) + it.quantity); }
    let total = 0;
    const lines = [];
    for (const [key, qty] of merged) {
      if (key === 'single') { const p = Number(listing.price_min || 0); total += p * qty; lines.push({ v: null, qty, price: listing.price_min, label: listing.title }); continue; }
      const v = variants.find((x) => x.id === key);
      if (!v) throw badRequest('One of the selected variants is no longer available');
      if (v.stock !== null) {
        // Atomic reservation: only succeeds while enough stock remains.
        const r = await c.query('UPDATE product_variants SET stock = stock - $1 WHERE id = $2 AND stock >= $1', [qty, v.id]);
        if (!r.rowCount) throw conflict(`Only ${v.stock} of "${v.label}" left in stock`);
      }
      const price = v.price !== null ? v.price : listing.price_min;
      total += Number(price || 0) * qty;
      lines.push({ v, qty, price, label: [v.label, v.size, v.colour].filter(Boolean).join(' · ') });
    }
    const interactionId = await insertInteraction(c, user, listing, 'PRODUCT_ORDER', { note, estimatedTotal: listing.pricing_type === 'QUOTE' ? null : total });
    await c.query('INSERT INTO product_orders (interaction_id, fulfilment_method, delivery_location, contact_phone) VALUES ($1,$2,$3,$4)', [interactionId, fulfilmentMethod, fulfilmentMethod === 'DELIVERY' ? deliveryLocation : null, contactPhone || user.phone || null]);
    for (const l of lines) await c.query('INSERT INTO interaction_items (interaction_id, product_variant_id, label, quantity, unit_price, stock_reserved) VALUES ($1,$2,$3,$4,$5,$6)', [interactionId, l.v ? l.v.id : null, l.label, l.qty, l.price, !!(l.v && l.v.stock !== null)]);
    await afterSubmit(c, user, listing, interactionId, 'Product order');
    return interactionId;
  });
  return getForUser(user, id);
}

// ---------------------------------------------------------------------------------------------------------------------
async function releaseResources(c, interactionId) {
  await c.query('UPDATE appointment_details SET slot_active = false WHERE interaction_id = $1', [interactionId]);
  const items = (await c.query('SELECT id, product_variant_id, quantity FROM interaction_items WHERE interaction_id = $1 AND stock_reserved', [interactionId])).rows;
  for (const it of items) {
    if (it.product_variant_id) await c.query('UPDATE product_variants SET stock = stock + $1 WHERE id = $2 AND stock IS NOT NULL', [it.quantity, it.product_variant_id]);
    await c.query('UPDATE interaction_items SET stock_reserved = false WHERE id = $1', [it.id]);
  }
}

async function applyAction(user, interactionId, { action, note, proposedStartsAt }) {
  await db.tx(async (c) => {
    // Lock the row so concurrent actions are processed one at a time.
    const { rows } = await c.query(
      `SELECT i.*, b.name AS business_name, l.slot_minutes FROM interactions i JOIN businesses b ON b.id = i.business_id LEFT JOIN listings l ON l.id = i.listing_id WHERE i.id = $1 FOR UPDATE OF i`, [interactionId]);
    const it = rows[0];
    if (!it) throw notFound('Not found');
    const isCustomer = it.customer_id === user.id;
    const isProvider = (await c.query('SELECT 1 FROM business_members WHERE business_id = $1 AND user_id = $2', [it.business_id, user.id])).rowCount > 0;
    if (!isCustomer && !isProvider) throw notFound('Not found'); // never reveal other people's interactions

    const rule = (TRANSITIONS[it.type][it.status] || {})[action];
    if (!rule) throw conflict(`You can’t ${action.toLowerCase().replace('_', ' ')} when the status is ${it.status.replace(/_/g, ' ').toLowerCase()}`);
    const side = rule.side === 'BOTH' ? (isProvider ? 'PROVIDER' : 'CUSTOMER') : rule.side;
    if (rule.side !== 'BOTH' && ((rule.side === 'CUSTOMER' && !isCustomer) || (rule.side === 'PROVIDER' && !isProvider))) throw forbidden('You can’t perform this action on this item');
    if (rule.side === 'BOTH' && !(side === 'PROVIDER' ? isProvider : isCustomer)) throw forbidden('You can’t perform this action on this item');
    if (rule.needs) {
      const po = (await c.query('SELECT fulfilment_method FROM product_orders WHERE interaction_id = $1', [interactionId])).rows[0];
      if (!po || po.fulfilment_method !== rule.needs) throw conflict(rule.needs === 'PICKUP' ? 'Only pickup orders can be marked ready for pickup' : 'Only delivery orders can be dispatched');
    }

    const metadata = {};
    if (action === 'CANCEL' && side === 'CUSTOMER' && it.type === 'APPOINTMENT' && it.status === 'CONFIRMED') {
      const ap = (await c.query('SELECT starts_at FROM appointment_details WHERE interaction_id = $1', [interactionId])).rows[0];
      if (new Date(ap.starts_at).getTime() - Date.now() < CUSTOMER_CANCEL_BEFORE_MS) throw conflict('Confirmed appointments can only be cancelled up to 2 hours before the start time. Please contact the provider.');
    }
    if (action === 'PROPOSE_TIME') {
      if (!proposedStartsAt) throw badRequest('Choose the time you want to propose');
      const slot = await assertSlotAvailable(c, it.business_id, it.slot_minutes || 60, proposedStartsAt, { excludeInteractionId: interactionId });
      // The proposed slot is held (unique index) but is not a confirmed booking until the customer accepts.
      await c.query('UPDATE appointment_details SET starts_at = $1, ends_at = $2 WHERE interaction_id = $3', [slot.start, slot.end, interactionId]);
      metadata.proposedStartsAt = slot.start.toISOString();
    }
    if (['DECLINE', 'CANCEL', 'DECLINE_PROPOSAL'].includes(action)) await releaseResources(c, interactionId);

    const to = rule.to;
    await c.query(`UPDATE interactions SET status = $1, updated_at = now(), completed_at = CASE WHEN $1 = 'COMPLETED' THEN now() ELSE completed_at END WHERE id = $2`, [to, interactionId]);
    await addEvent(c, interactionId, { actorId: user.id, side, type: EVENT_LABEL[action], from: it.status, to, note, metadata });

    // Notifications to the other party
    const T = `${it.listing_title}`;
    const toCustomer = (type, title, body) => notify(c, { userId: it.customer_id, type, title, body, link: `/activity/${interactionId}`, interactionId });
    const toProvider = (type, title, body) => notifyBusiness(c, it.business_id, { type, title, body, link: `/dashboard/interactions/${interactionId}`, interactionId });
    const noteSuffix = note ? ` Note: ${note}` : '';
    switch (action) {
      case 'ACCEPT': await toCustomer('INTERACTION_ACCEPTED', it.type === 'APPOINTMENT' ? 'Appointment accepted' : it.type === 'SERVICE_REQUEST' ? 'Service request accepted' : 'Order accepted', it.type === 'SERVICE_REQUEST' ? `${it.business_name} will contact you to agree on price and collection.${noteSuffix}` : `${T} with ${it.business_name}.${noteSuffix}`); break;
      case 'DECLINE': await toCustomer('INTERACTION_DECLINED', it.type === 'APPOINTMENT' ? 'Appointment declined' : it.type === 'SERVICE_REQUEST' ? 'Service request declined' : 'Order declined', `${T}.${noteSuffix}`); break;
      case 'PROPOSE_TIME': await toCustomer('TIME_PROPOSED', 'New time proposed', `${it.business_name} suggested a different time for ${T}. Please accept or decline.${noteSuffix}`); break;
      case 'ACCEPT_PROPOSAL': await toProvider('PROPOSAL_ACCEPTED', 'Customer accepted the new time', T); break;
      case 'DECLINE_PROPOSAL': await toProvider('PROPOSAL_DECLINED', 'Customer declined the new time', T); break;
      case 'CONFIRM': await toCustomer('INTERACTION_CONFIRMED', 'Arrangements confirmed', `${T} is confirmed with ${it.business_name}.`); break;
      case 'MARK_READY': await toCustomer('ORDER_READY', 'Order ready for pickup', `${T} is ready at ${it.business_name}.`); break;
      case 'DISPATCH': await toCustomer('ORDER_DISPATCHED', 'Order dispatched', `${T} is on its way.`); break;
      case 'COMPLETE': await toCustomer('INTERACTION_COMPLETED', 'Completed — how did it go?', `${T} was marked completed. You can now leave a review.`); break;
      case 'CANCEL': if (side === 'CUSTOMER') await toProvider('INTERACTION_CANCELLED', 'Customer cancelled', T); else await toCustomer('INTERACTION_CANCELLED', 'Cancelled by the provider', `${T}.${noteSuffix}`); break;
      default: break;
    }
  });
  return getForUser(user, interactionId);
}

// ---------------------------------------------------------------------------------------------------------------------
/** Detail view. Customers see their own; business members see their business's; everyone else gets 404. */
async function getForUser(user, id) {
  const { rows } = await db.query(
    `SELECT i.*, b.name AS business_name, b.slug AS business_slug, b.phone AS business_phone, b.whatsapp AS business_whatsapp, b.profile_image_url AS business_image,
            cu.full_name AS customer_name, cu.phone AS customer_phone,
            (SELECT url FROM listing_images li WHERE li.listing_id = i.listing_id ORDER BY li.sort_order LIMIT 1) AS listing_image,
            EXISTS (SELECT 1 FROM business_members m WHERE m.business_id = i.business_id AND m.user_id = $2) AS is_provider
       FROM interactions i JOIN businesses b ON b.id = i.business_id JOIN users cu ON cu.id = i.customer_id WHERE i.id = $1`, [id, user.id]);
  const it = rows[0];
  if (!it || (it.customer_id !== user.id && !it.is_provider && user.role !== 'ADMIN')) throw notFound('Not found');
  const viewerSide = it.customer_id === user.id ? 'CUSTOMER' : it.is_provider ? 'PROVIDER' : 'ADMIN';

  const [items, events, ap, sr, po, review] = await Promise.all([
    db.query('SELECT id, label, quantity, unit_price FROM interaction_items WHERE interaction_id = $1 ORDER BY label', [id]),
    db.query('SELECT id, actor_side, event_type, from_status, to_status, note, metadata, created_at FROM interaction_events WHERE interaction_id = $1 ORDER BY id', [id]),
    db.query('SELECT requested_starts_at, starts_at, ends_at FROM appointment_details WHERE interaction_id = $1', [id]),
    db.query('SELECT collection_location, details FROM service_request_details WHERE interaction_id = $1', [id]),
    db.query('SELECT fulfilment_method, delivery_location, contact_phone FROM product_orders WHERE interaction_id = $1', [id]),
    db.query('SELECT id, rating, body, created_at FROM reviews WHERE interaction_id = $1', [id]),
  ]);

  const allowed = [];
  if (viewerSide !== 'ADMIN') {
    for (const [action, rule] of Object.entries(TRANSITIONS[it.type][it.status] || {})) {
      const ok = rule.side === 'BOTH' || rule.side === viewerSide;
      if (!ok) continue;
      if (rule.needs) {
        const m = po.rows[0] && po.rows[0].fulfilment_method;
        if (m !== rule.needs) continue;
      }
      allowed.push(action);
    }
  }
  const showCustomerContact = viewerSide !== 'CUSTOMER'; // only the business (and admins) see the customer's phone
  return {
    id: it.id, type: it.type, status: it.status, listingId: it.listing_id, listingTitle: it.listing_title, listingImage: it.listing_image,
    customerNote: it.customer_note, estimatedTotal: it.estimated_total === null ? null : Number(it.estimated_total),
    createdAt: it.created_at, updatedAt: it.updated_at, completedAt: it.completed_at, viewerSide, allowedActions: allowed,
    business: { id: it.business_id, name: it.business_name, slug: it.business_slug, profileImageUrl: it.business_image,
      phone: it.business_phone, whatsappUrl: whatsappLink(it.business_whatsapp || it.business_phone, `Hi, about my ${it.type.replace('_', ' ').toLowerCase()} for "${it.listing_title}" on QejaniLink.`), phoneUrl: telLink(it.business_phone || it.business_whatsapp) },
    customer: showCustomerContact ? { id: it.customer_id, name: it.customer_name, phone: it.customer_phone, whatsappUrl: whatsappLink(it.customer_phone, `Hi ${it.customer_name}, about your ${it.type.replace('_', ' ').toLowerCase()} for "${it.listing_title}" on QejaniLink.`), phoneUrl: telLink(it.customer_phone) } : { id: it.customer_id, name: it.customer_name },
    items: items.rows.map((r) => ({ id: r.id, label: r.label, quantity: r.quantity, unitPrice: r.unit_price === null ? null : Number(r.unit_price) })),
    appointment: ap.rows[0] ? { requestedStartsAt: ap.rows[0].requested_starts_at, startsAt: ap.rows[0].starts_at, endsAt: ap.rows[0].ends_at } : null,
    serviceRequest: sr.rows[0] ? { collectionLocation: sr.rows[0].collection_location, details: sr.rows[0].details } : null,
    order: po.rows[0] ? { fulfilmentMethod: po.rows[0].fulfilment_method, deliveryLocation: po.rows[0].delivery_location, contactPhone: po.rows[0].contact_phone } : null,
    review: review.rows[0] ? { id: review.rows[0].id, rating: review.rows[0].rating, body: review.rows[0].body, createdAt: review.rows[0].created_at } : null,
    canReview: viewerSide === 'CUSTOMER' && it.status === 'COMPLETED' && !review.rowCount,
    events: events.rows.map((e) => ({ id: Number(e.id), actorSide: e.actor_side, type: e.event_type, fromStatus: e.from_status, toStatus: e.to_status, note: e.note, metadata: e.metadata, createdAt: e.created_at })),
  };
}

const SUMMARY = `i.id, i.type, i.status, i.listing_title, i.estimated_total, i.created_at, i.updated_at, b.name AS business_name, b.slug AS business_slug,
  (SELECT starts_at FROM appointment_details a WHERE a.interaction_id = i.id) AS starts_at,
  (SELECT count(*)::int FROM reviews r WHERE r.interaction_id = i.id) AS reviewed`;
const summary = (r, extra = {}) => ({ id: r.id, type: r.type, status: r.status, listingTitle: r.listing_title, estimatedTotal: r.estimated_total === null ? null : Number(r.estimated_total), businessName: r.business_name, businessSlug: r.business_slug, startsAt: r.starts_at, createdAt: r.created_at, updatedAt: r.updated_at, hasReview: r.reviewed > 0, ...extra });

function filters(base, { type, status, group }) {
  const where = [...base.where]; const vals = [...base.vals];
  if (type) { vals.push(type); where.push(`i.type = $${vals.length}`); }
  if (status) { vals.push(status); where.push(`i.status = $${vals.length}`); }
  if (group === 'active') { vals.push(ACTIVE_STATUSES); where.push(`i.status = ANY($${vals.length}::text[])`); }
  if (group === 'past') { vals.push(CLOSED_STATUSES); where.push(`i.status = ANY($${vals.length}::text[])`); }
  return { where: where.join(' AND '), vals };
}

async function listMine(user, query, paging) {
  const f = filters({ where: ['i.customer_id = $1'], vals: [user.id] }, query);
  const [items, total] = await Promise.all([
    db.query(`SELECT ${SUMMARY} FROM interactions i JOIN businesses b ON b.id = i.business_id WHERE ${f.where} ORDER BY i.updated_at DESC LIMIT ${paging.pageSize} OFFSET ${paging.offset}`, f.vals),
    db.query(`SELECT count(*)::int AS n FROM interactions i WHERE ${f.where}`, f.vals),
  ]);
  return { items: items.rows.map((r) => summary(r)), total: total.rows[0].n };
}

async function listForBusiness(user, businessId, query, paging) {
  const m = await db.query('SELECT 1 FROM business_members WHERE business_id = $1 AND user_id = $2', [businessId, user.id]);
  if (!m.rowCount) throw notFound('Business not found');
  const f = filters({ where: ['i.business_id = $1'], vals: [businessId] }, query);
  const [items, total] = await Promise.all([
    db.query(`SELECT ${SUMMARY}, cu.full_name AS customer_name FROM interactions i JOIN businesses b ON b.id = i.business_id JOIN users cu ON cu.id = i.customer_id WHERE ${f.where} ORDER BY (i.status = 'PENDING_RESPONSE') DESC, i.updated_at DESC LIMIT ${paging.pageSize} OFFSET ${paging.offset}`, f.vals),
    db.query(`SELECT count(*)::int AS n FROM interactions i WHERE ${f.where}`, f.vals),
  ]);
  return { items: items.rows.map((r) => summary(r, { customerName: r.customer_name })), total: total.rows[0].n };
}

module.exports = { createAppointment, createServiceRequest, createOrder, applyAction, getForUser, listMine, listForBusiness, TRANSITIONS, ACTIVE_STATUSES, CLOSED_STATUSES };
