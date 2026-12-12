'use strict';
/**
 * Stale-interaction reminders. Run by Vercel Cron (GET /api/jobs/reminders, see vercel.json) or `node server/jobs/reminders.js`.
 * Providers are nudged about requests waiting > 24h and accepted work open > 3 days. Nothing is ever auto-completed or auto-cancelled.
 * Each interaction is reminded at most once per 24h (interactions.last_reminded_at).
 */
const db = require('../config/db');
const { notifyBusiness } = require('../services/notificationService');

async function run() {
  const { rows } = await db.query(
    `SELECT id, business_id, type, status, listing_title FROM interactions
      WHERE ((status = 'PENDING_RESPONSE' AND updated_at < now() - interval '24 hours')
          OR (status IN ('ACCEPTED','READY_FOR_PICKUP','DISPATCHED','ACCEPTED_ARRANGEMENTS_PENDING','CONFIRMED') AND updated_at < now() - interval '3 days'))
        AND (last_reminded_at IS NULL OR last_reminded_at < now() - interval '24 hours') LIMIT 500`);
  for (const r of rows) {
    await db.tx(async (c) => {
      const waiting = r.status === 'PENDING_RESPONSE';
      await notifyBusiness(c, r.business_id, {
        type: 'REMINDER', title: waiting ? 'A customer is still waiting for your reply' : 'Remember to update this request',
        body: `${r.listing_title} — ${waiting ? 'respond to the request' : 'mark it completed when it is done'}.`, link: `/dashboard/interactions/${r.id}`, interactionId: r.id });
      await c.query('UPDATE interactions SET last_reminded_at = now() WHERE id = $1', [r.id]);
    });
  }
  return rows.length;
}
module.exports = { run };
if (require.main === module) run().then((n) => { console.log(`reminded ${n}`); return require('../config/db').close(); }).catch((e) => { console.error(e); process.exit(1); });
