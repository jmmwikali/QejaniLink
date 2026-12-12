// Central API client. Auth uses an HttpOnly cookie set by the server, so no token is ever stored in JavaScript or localStorage.
// State-changing requests send the CSRF token (double-submit cookie) in X-CSRF-Token.
export class ApiError extends Error {
  constructor(message, status, errors) { super(message); this.status = status; this.errors = errors || []; }
  /** Field-level errors keyed by field name, for forms. */
  get fieldErrors() { const o = {}; for (const e of this.errors) if (e.field && !o[e.field]) o[e.field] = e.message; return o; }
}

const getCookie = (name) => { const m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : null; };
let csrfPromise = null;
async function csrfToken() {
  const existing = getCookie('ql_csrf');
  if (existing) return existing;
  if (!csrfPromise) csrfPromise = fetch('/api/auth/csrf', { credentials: 'same-origin' }).then(() => getCookie('ql_csrf')).finally(() => { csrfPromise = null; });
  return csrfPromise;
}

function qs(query) {
  if (!query) return '';
  const p = new URLSearchParams();
  Object.entries(query).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.append(k, v); });
  const s = p.toString();
  return s ? `?${s}` : '';
}

async function request(method, path, { body, query, form } = {}, retried = false) {
  const headers = {};
  if (method !== 'GET') headers['X-CSRF-Token'] = (await csrfToken()) || '';
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(`/api${path}${qs(query)}`, { method, headers, credentials: 'same-origin', body: form || (body !== undefined ? JSON.stringify(body) : undefined) });
  } catch (e) {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }
  let json = null;
  try { json = await res.json(); } catch (_) { /* non-JSON */ }
  if (res.status === 403 && !retried && json && /security check/i.test(json.message || '')) { await fetch('/api/auth/csrf', { credentials: 'same-origin' }); return request(method, path, { body, query, form }, true); }
  if (!res.ok || !json || json.success === false) throw new ApiError((json && json.message) || 'Something went wrong. Please try again.', res.status, json && json.errors);
  return json.data;
}

export const api = {
  get: (path, query) => request('GET', path, { query }),
  post: (path, body) => request('POST', path, { body: body === undefined ? {} : body }),
  put: (path, body) => request('PUT', path, { body: body === undefined ? {} : body }),
  patch: (path, body) => request('PATCH', path, { body }),
  del: (path) => request('DELETE', path, {}),
  upload: (file, kind) => { const form = new FormData(); form.append('file', file); return request('POST', `/uploads?kind=${kind}`, { form }); },
};
