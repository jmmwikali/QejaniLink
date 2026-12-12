import { api, ApiError } from './api';

afterEach(() => { jest.restoreAllMocks(); document.cookie = 'ql_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT'; });

test('sends the CSRF header on writes but not reads, and uses same-origin credentials (no localStorage tokens)', async () => {
  document.cookie = 'ql_csrf=abc123';
  const f = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true, data: { ok: 1 } }) });
  await api.get('/saved'); expect(f.mock.calls[0][1].headers['X-CSRF-Token']).toBeUndefined();
  await api.post('/auth/logout'); expect(f.mock.calls[1][1].headers['X-CSRF-Token']).toBe('abc123'); expect(f.mock.calls[1][1].credentials).toBe('same-origin');
  expect(window.localStorage.length).toBe(0);
});
test('raises ApiError with field errors from the server', async () => {
  document.cookie = 'ql_csrf=abc123';
  jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 422, json: async () => ({ success: false, message: 'email: bad', errors: [{ field: 'email', message: 'bad' }] }) });
  await expect(api.post('/auth/login', {})).rejects.toMatchObject({ status: 422, message: 'email: bad' });
  try { await api.post('/auth/login', {}); } catch (e) { expect(e).toBeInstanceOf(ApiError); expect(e.fieldErrors).toEqual({ email: 'bad' }); }
});
test('network failures give a friendly message', async () => {
  document.cookie = 'ql_csrf=abc123';
  jest.spyOn(global, 'fetch').mockRejectedValue(new TypeError('failed'));
  await expect(api.get('/x')).rejects.toThrow(/cannot reach the server/i);
});
