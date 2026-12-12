const h = require('../helpers/app');
const mailer = require('../../server/services/mailer');
let app;
beforeAll(async () => { app = await h.setup(); });

describe('authentication', () => {
  test('registers a customer, signs in via HTTP-only cookie, and returns the profile', async () => {
    const { a, user } = await h.registerUser({ fullName: 'Amina W' });
    expect(user.role).toBe('CUSTOMER');
    const me = await a.get('/api/auth/me');
    expect(me.body.data.user.fullName).toBe('Amina W');
    const cookies = (await a.raw.get('/api/auth/csrf')).headers['set-cookie'] || [];
    expect(cookies.join(';')).not.toMatch(/password/i);
  });

  test('session cookie is HttpOnly', async () => {
    const a = await h.agent();
    const res = await a.post('/api/auth/register').send({ fullName: 'Cookie Check', email: 'cookie@test.dev', password: 'Password123' });
    const session = res.headers['set-cookie'].find((c) => c.startsWith('ql_session='));
    expect(session).toMatch(/HttpOnly/i);
    expect(session).toMatch(/SameSite=Lax/i);
  });

  test('users cannot register themselves as administrators or business owners', async () => {
    const a = await h.agent();
    const res = await a.post('/api/auth/register').send({ fullName: 'Sneaky', email: 'sneaky@test.dev', password: 'Password123', role: 'ADMIN' });
    expect(res.status).toBe(422);
    const res2 = await a.post('/api/auth/register').send({ fullName: 'Sneaky', email: 'sneaky@test.dev', password: 'Password123', adminPermissions: ['*'] });
    expect(res2.status).toBe(422);
  });

  test('rejects weak passwords, bad emails and duplicate accounts', async () => {
    const a = await h.agent();
    expect((await a.post('/api/auth/register').send({ fullName: 'Weak', email: 'weak@test.dev', password: 'short' })).status).toBe(422);
    expect((await a.post('/api/auth/register').send({ fullName: 'Weak', email: 'weak@test.dev', password: 'nodigitshere' })).status).toBe(422);
    expect((await a.post('/api/auth/register').send({ fullName: 'Bad', email: 'not-an-email', password: 'Password123' })).status).toBe(422);
    await h.registerUser({ email: 'dupe@test.dev' });
    const dup = await a.post('/api/auth/register').send({ fullName: 'Dupe', email: 'DUPE@test.dev', password: 'Password123' });
    expect(dup.status).toBe(409);
  });

  test('login succeeds with the right password and fails generically otherwise', async () => {
    await h.registerUser({ email: 'login@test.dev' });
    const a = await h.agent();
    const bad = await a.post('/api/auth/login').send({ email: 'login@test.dev', password: 'Wrong12345' });
    expect(bad.status).toBe(401);
    const unknown = await a.post('/api/auth/login').send({ email: 'nobody@test.dev', password: 'Wrong12345' });
    expect(unknown.status).toBe(401);
    expect(unknown.body.message).toBe(bad.body.message); // no user enumeration
    expect((await a.post('/api/auth/login').send({ email: 'login@test.dev', password: 'Password123' })).status).toBe(200);
  });

  test('logout clears the session; protected routes return 401 when signed out', async () => {
    const { a } = await h.registerUser();
    expect((await a.get('/api/saved')).status).toBe(200);
    await a.post('/api/auth/logout').send({});
    expect((await a.get('/api/saved')).status).toBe(401);
  });

  test('state-changing requests without the CSRF header are rejected', async () => {
    const { a } = await h.registerUser();
    const res = await a.raw.post('/api/auth/logout').send({}); // no X-CSRF-Token
    expect(res.status).toBe(403);
  });

  test('password reset: token works once, revokes old sessions, and old password stops working', async () => {
    const { a, email } = await h.registerUser({ email: 'reset@test.dev' });
    const anon = await h.agent();
    const r = await anon.post('/api/auth/forgot-password').send({ email });
    expect(r.status).toBe(200);
    const unknown = await anon.post('/api/auth/forgot-password').send({ email: 'ghost@test.dev' });
    expect(unknown.body.message).toBe(r.body.message); // same response either way
    const token = new URL(mailer.lastReset.link).searchParams.get('token');
    expect((await anon.post('/api/auth/reset-password').send({ token: 'x'.repeat(40), password: 'NewPassword1' })).status).toBe(400);
    expect((await anon.post('/api/auth/reset-password').send({ token, password: 'NewPassword1' })).status).toBe(200);
    expect((await anon.post('/api/auth/reset-password').send({ token, password: 'AnotherPass1' })).status).toBe(400); // single use
    expect((await a.get('/api/auth/me')).body.data.user).toBeNull(); // existing session revoked
    expect((await anon.post('/api/auth/login').send({ email, password: 'Password123' })).status).toBe(401);
    expect((await anon.post('/api/auth/login').send({ email, password: 'NewPassword1' })).status).toBe(200);
  });

  test('changing password signs out other devices but keeps the current one', async () => {
    const { a, email } = await h.registerUser({ email: 'change@test.dev' });
    const other = await h.loginAs(email);
    const res = await a.post('/api/auth/change-password').send({ currentPassword: 'Password123', newPassword: 'Brand-new-pass1' });
    expect(res.status).toBe(200);
    expect((await a.get('/api/auth/me')).body.data.user).not.toBeNull();
    expect((await other.get('/api/auth/me')).body.data.user).toBeNull();
    expect((await a.post('/api/auth/change-password').send({ currentPassword: 'wrong', newPassword: 'Another-pass1' })).status).toBe(400);
  });

  test('profile updates validate input', async () => {
    const { a } = await h.registerUser();
    expect((await a.patch('/api/auth/me').send({ fullName: 'New Name', phone: '+254 711 222 333' })).body.data.user.phone).toBe('254711222333');
    expect((await a.patch('/api/auth/me').send({ phone: '123' })).status).toBe(422);
    expect((await a.patch('/api/auth/me').send({ role: 'ADMIN' })).status).toBe(422);
    expect((await a.patch('/api/auth/me').send({ avatarUrl: 'https://evil.example/x.png' })).status).toBe(400);
  });

  test('suspended accounts cannot sign in and existing sessions stop working', async () => {
    const { a, user, email } = await h.registerUser({ email: 'susp@test.dev' });
    await h.db.query(`UPDATE users SET status = 'SUSPENDED' WHERE id = $1`, [user.id]);
    expect((await a.get('/api/auth/me')).body.data.user).toBeNull();
    const fresh = await h.agent();
    expect((await fresh.post('/api/auth/login').send({ email, password: 'Password123' })).status).toBe(403);
  });
});
