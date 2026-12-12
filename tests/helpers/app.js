'use strict';
// Shared integration-test harness: one in-process PostgreSQL (PGlite) per test file, real migrations, real Express app.
const request = require('supertest');
const db = require('../../server/config/db');
const { runMigrations } = require('../../database/migrate');
const { seedReference } = require('../../database/seeds/reference');

let app;
async function setup() {
  await runMigrations({ db: db.raw ? { query: db.query, tx: db.tx } : db, log: () => {} });
  await seedReference(db);
  app = require('../../server/app');
  return app;
}

/** A supertest agent that keeps cookies and automatically sends the CSRF header. */
async function agent() {
  const a = request.agent(app);
  const res = await a.get('/api/auth/csrf');
  const token = res.body.data.csrfToken;
  const wrap = {};
  wrap.get = (url) => a.get(url);
  for (const m of ['post', 'put', 'patch', 'delete']) wrap[m] = (url) => a[m](url).set('X-CSRF-Token', token);
  wrap.raw = a;
  return wrap;
}

let counter = 0;
async function registerUser(overrides = {}) {
  const a = await agent();
  const email = overrides.email || `user${Date.now()}${counter++}@test.dev`;
  const res = await a.post('/api/auth/register').send({ fullName: 'Test User', email, password: 'Password123', phone: '0712345678', ...overrides });
  if (res.status !== 201) throw new Error('register failed ' + JSON.stringify(res.body));
  return { a, user: res.body.data.user, email };
}
async function makeAdmin(email, perms = ['*']) {
  await db.query(`UPDATE users SET role = 'ADMIN', admin_permissions = $2, token_version = token_version + 1 WHERE lower(email) = lower($1)`, [email, perms]);
}
async function loginAs(email, password = 'Password123') {
  const a = await agent();
  const res = await a.post('/api/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error('login failed ' + JSON.stringify(res.body));
  return a;
}
const categoryByName = async (name) => (await db.query('SELECT id FROM categories WHERE name = $1', [name])).rows[0].id;
const subByName = async (name) => (await db.query('SELECT id FROM subcategories WHERE name = $1 LIMIT 1', [name])).rows[0].id;
const universityId = async () => (await db.query('SELECT id FROM universities ORDER BY name LIMIT 1')).rows[0].id;

/** Local storage provider is in use during tests, so we point images at its public prefix. */
const fakeImage = (n = 1) => `/uploads/test/${n}.png`;

async function createBusiness(a, overrides = {}) {
  const res = await a.post('/api/businesses').send({
    name: 'Test Business', description: 'Does things', categoryId: await categoryByName('Nails & Beauty'), subcategoryId: await subByName('Nail technician'),
    universityIds: [await universityId()], locationText: 'Near the gate', phone: '0712000111', ...overrides });
  if (res.status !== 201) throw new Error('create business failed ' + JSON.stringify(res.body));
  return res.body.data.business;
}
async function createListing(a, businessId, overrides = {}) {
  const base = {
    businessId, title: 'Gel manicure', description: 'Nice nails', categoryId: await categoryByName('Nails & Beauty'), subcategoryId: await subByName('Nail technician'),
    listingType: 'SERVICE', interactionMethod: 'APPOINTMENT', pricingType: 'FIXED', priceMin: 800, slotMinutes: 60,
    serviceOptions: [{ groupName: 'Style', name: 'Plain', price: 800 }] };
  const res = await a.post('/api/listings').send({ ...base, ...overrides });
  if (res.status !== 201) throw new Error('create listing failed ' + JSON.stringify(res.body));
  return res.body.data.listing;
}
/** Next weekday (Mon-Sat, EAT) at the given HH:MM, expressed as an ISO string. Business default hours are 08:00-18:00, Sunday closed. */
function futureSlot(daysAhead = 3, hhmm = '10:00') {
  const d = new Date(Date.now() + 3 * 3600 * 1000 + daysAhead * 86400000);
  while (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h - 3, m)).toISOString();
}

module.exports = { setup, agent, registerUser, makeAdmin, loginAs, createBusiness, createListing, categoryByName, subByName, universityId, futureSlot, fakeImage, db };
