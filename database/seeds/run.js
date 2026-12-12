'use strict';
// npm run seed                  -> reference data + demo dataset (empty database only)
// npm run seed -- --reset       -> DELETE all users and activity, then load the demo dataset
// npm run seed -- --reference   -> reference data only (universities, categories). Safe in production.
const db = require('../../server/config/db');
const { runMigrations } = require('../migrate');
const { seedReference } = require('./reference');

(async () => {
  const referenceOnly = process.argv.includes('--reference');
  // Loaded only for demo runs, and checked before anything touches the database.
  const demo = referenceOnly ? null : require('./dev');
  if (demo) console.log(`Seeding demo data into: ${demo.assertSafeTarget()}`);
  await runMigrations({ db, log: () => {} });
  await seedReference(db);
  console.log('Reference data (universities, categories) is in place.');
  if (demo) {
    const summary = await demo.seedDev(db, { reset: process.argv.includes('--reset') });
    console.log(JSON.stringify(summary, null, 2));
    console.log(`Demo data loaded. Every account uses the password ${demo.DEV_PASSWORD} (admin: admin@qejanilink.com).`);
  }
  await db.close();
})().catch(async (e) => { console.error('Seed failed:', e.message); await db.close().catch(() => {}); process.exit(1); });
