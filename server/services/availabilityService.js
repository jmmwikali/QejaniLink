'use strict';
const db = require('../config/db');
const { badRequest, notFound } = require('../utils/http');
const { eatToUtc, weekdayOf, timeToMinutes, isValidDateStr, todayEat } = require('../utils/time');

const MAX_ADVANCE_DAYS = 60;
const LEAD_MINUTES = 30;

/**
 * Computes the slots for one calendar day (East Africa Time) for a business and slot length.
 * `client` can be a transaction client so re-validation at booking time sees the latest bookings.
 */
async function computeSlots(client, businessId, slotMinutes, dateStr, { excludeInteractionId = null } = {}) {
  if (!isValidDateStr(dateStr)) throw badRequest('Choose a valid date');
  const today = todayEat();
  if (dateStr < today) return [];
  const diffDays = (new Date(dateStr) - new Date(today)) / 86400000;
  if (diffDays > MAX_ADVANCE_DAYS) throw badRequest(`Bookings open up to ${MAX_ADVANCE_DAYS} days ahead`);

  const [hoursRes, offRes] = await Promise.all([
    client.query('SELECT is_closed, opens_at, closes_at, break_start, break_end FROM business_hours WHERE business_id = $1 AND weekday = $2', [businessId, weekdayOf(dateStr)]),
    client.query('SELECT 1 FROM business_time_off WHERE business_id = $1 AND off_date = $2', [businessId, dateStr]),
  ]);
  const h = hoursRes.rows[0];
  if (!h || h.is_closed || offRes.rowCount) return [];

  const open = timeToMinutes(h.opens_at); const close = timeToMinutes(h.closes_at);
  const bs = timeToMinutes(h.break_start); const be = timeToMinutes(h.break_end);
  const dayStart = eatToUtc(dateStr, 0); const dayEnd = eatToUtc(dateStr, 24 * 60);
  const booked = await client.query(
    `SELECT starts_at FROM appointment_details WHERE business_id = $1 AND slot_active AND starts_at >= $2 AND starts_at < $3 ${excludeInteractionId ? 'AND interaction_id <> $4' : ''}`,
    excludeInteractionId ? [businessId, dayStart, dayEnd, excludeInteractionId] : [businessId, dayStart, dayEnd]);
  const taken = new Set(booked.rows.map((r) => new Date(r.starts_at).getTime()));
  const earliest = Date.now() + LEAD_MINUTES * 60000;

  const slots = [];
  for (let m = open; m + slotMinutes <= close; m += slotMinutes) {
    if (bs !== null && m < be && m + slotMinutes > bs) continue; // overlaps the break
    const start = eatToUtc(dateStr, m); const end = eatToUtc(dateStr, m + slotMinutes);
    slots.push({ start: start.toISOString(), end: end.toISOString(), available: !taken.has(start.getTime()) && start.getTime() >= earliest });
  }
  return slots;
}

async function getSlotsForListing(listingId, dateStr) {
  const { rows } = await db.query(
    `SELECT l.business_id, l.slot_minutes FROM listings l JOIN businesses b ON b.id = l.business_id
      WHERE l.id = $1 AND l.interaction_method = 'APPOINTMENT' AND l.is_active AND l.moderation_status = 'APPROVED' AND l.deleted_at IS NULL AND b.verification_status <> 'SUSPENDED' AND b.deleted_at IS NULL`, [listingId]);
  if (!rows[0]) throw notFound('Listing not found');
  return computeSlots(db, rows[0].business_id, rows[0].slot_minutes, dateStr);
}

/** Throws unless `startIso` is an exact, currently available slot start. Use inside the booking transaction. */
async function assertSlotAvailable(client, businessId, slotMinutes, startIso, opts) {
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) throw badRequest('Choose a valid time');
  const dateStr = new Date(start.getTime() + 3 * 3600 * 1000).toISOString().slice(0, 10);
  const slots = await computeSlots(client, businessId, slotMinutes, dateStr, opts);
  const match = slots.find((s) => new Date(s.start).getTime() === start.getTime());
  if (!match) throw badRequest('That time is outside the provider’s available hours');
  if (!match.available) { const { conflict } = require('../utils/http'); throw conflict('That time slot is no longer available. Please pick another.'); }
  return { start: new Date(match.start), end: new Date(match.end) };
}

module.exports = { computeSlots, getSlotsForListing, assertSlotAvailable };
