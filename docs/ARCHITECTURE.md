# Architecture & decisions

## Request flow
```
Browser (CRA SPA) ──/api/*──▶ Vercel rewrite ──▶ api/index.js ──▶ Express app (server/app.js)
                                                     helmet · CORS · JSON(100kb) · cookies · rate limit · CSRF · attachUser
                                                     routes ─▶ validate (zod) ─▶ controllers ─▶ services ─▶ SQL (pg)
```
* **Routes** wire middleware and validation only. **Controllers** translate HTTP to service calls. **Services** hold all business rules (state machine, availability, stock, permissions). Data access is parameterised SQL inside services (a separate repository layer was judged unnecessary indirection at this size; `server/repositories/` is reserved for when queries are shared across services).
* Response envelope: `{ success, message, data }` / `{ success:false, message, errors? }`. One central error handler maps validation (422), API (4xx), PostgreSQL constraint (409/400) and unexpected (500, no stack trace) errors.

## Shared interaction engine
One `interactions` table + a type-specific detail table (`appointment_details`, `service_request_details`, `product_orders`) + `interaction_items` + `interaction_events` (audit trail). The **state machine** is a single data structure (`TRANSITIONS` in `interactionService.js`) keyed by type → current status → action → `{to, side, needs?}`:
* `side` says who may act (CUSTOMER / PROVIDER / BOTH); the service resolves who the caller is from the database, never from the request.
* Callers who are neither the customer nor a member of the business get **404** (existence isn’t revealed).
* Each action runs in one transaction that locks the interaction row (`FOR UPDATE`), updates status, releases slot/stock when needed, writes an event and creates notifications.
* The API tells the UI which actions are currently allowed (`allowedActions`), so the UI never has to duplicate workflow rules.

Appointments: a slot is held by the unique partial index while a request is pending; a provider’s *proposed* time is held too but is not confirmed until the customer accepts. Customer cancellation of a confirmed appointment is blocked within 2 hours of the start. Orders reserve stock at submission and return it on decline/cancel (once). Nothing is ever auto-completed; stale items trigger reminders and show in the admin “stale” view.

## Authentication & sessions
* bcrypt (bcryptjs, pure JS so it works on serverless) password hashing.
* Session = signed JWT in an **HttpOnly, SameSite=Lax, Secure (prod)** cookie. No tokens in `localStorage`/JS.
* Every request loads the user and compares `users.token_version` with the token: **password change/reset, suspension, and “sign out everywhere” revoke sessions instantly**. Cost: one indexed query per authenticated request.
* **CSRF:** double-submit cookie (`ql_csrf` + `X-CSRF-Token`) on all non-GET requests.
* Registration schema is `.strict()` and has no role field; roles are assigned server-side (`CUSTOMER` → `BUSINESS_OWNER` when a first business is created). Admins are created only with `npm run create-admin`.
* Password reset: random 256-bit token, only its SHA-256 stored, 1h expiry, single use, uniform response for unknown emails.

## Serverless considerations
* `pg` pool is module-level (reused by warm invocations), `max` defaults to 3, `idleTimeoutMillis` 10s, unnamed prepared statements only → compatible with Supabase’s **transaction pooler**.
* No in-memory sessions. Uploads go to external storage (not the function filesystem).
* **Rate limiting** uses `express-rate-limit`’s in-memory store → limits are per warm instance (best-effort). For strict global limits, swap in a shared store such as Upstash Redis (`rate-limit-redis`); the limiter definitions are isolated in `server/middleware/rateLimit.js`.
* Cold starts load the whole Express app; config errors (missing env vars) are returned as a safe JSON 500 instead of crashing.

## Discovery & promotions
* Search ranks with one SQL expression (title match > category > business > description, plus rating, verification, recency). Pagination everywhere; LIKE wildcards are escaped.
* Promotions are not part of the score. Eligible promoted items (enabled placement, active window) are injected on page 1, **labelled**, limited, and ordered by an hour-based hash so equal advertisers rotate. All placements start **disabled**.
* The ranking expression is the place to add location/relevance signals later.

## Time zones
Stored UTC; displayed with `Africa/Nairobi`; business hours/slots are computed in EAT (UTC+3, no DST), so there is no daylight-saving logic.

## Frontend
CRA SPA, React Router 6, context for auth/toasts/business selection, one API client (`services/api.js`) used by typed-by-convention endpoint modules. Dashboards are code-split (`React.lazy`). All colours come from `styles/tokens.css` variables (a dark theme = override the variables). Provisional logo is one component (`components/common/Logo.js`) + `public/favicon.svg`.

## Decisions worth knowing
| Decision | Why |
|---|---|
| `pg` + SQL, no ORM | Requested; keeps queries explicit and pooler-friendly |
| bcryptjs instead of bcrypt | No native build on Vercel |
| zod for validation | Small, strict schemas shared by all routes |
| One booking per business per slot | Matches solo student providers; multi-staff would add a `staff_id`/capacity column |
| Business hours at business level, slot length at listing level | Providers set availability once; listings only define duration |
| Verification and suspension share one status column | Matches the requested status list; previous status is remembered for reactivation |
| Memory-store rate limits | No paid dependency; limitation documented |
| Email not wired | No paid provider allowed without approval; `services/mailer.js` is the single integration point |
