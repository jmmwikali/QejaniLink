# Implemented features, limitations and verification status

## Implemented
**Accounts & security** — register, login, logout, sign-out-everywhere, profile (name, phone, university, photo), change password, password-reset workflow, bcrypt, HttpOnly session cookie, CSRF protection, instant session revocation, rate limits on auth/upload/write endpoints, Helmet headers, CORS allow-list, strict zod validation on every route, safe error handling, role + per-area admin permissions enforced on the backend, protected frontend routes (UX only).

**Businesses** — registration (category/subcategory, one or more universities, location, phone/WhatsApp, profile + cover image), public profile (rating, reviews, listings, hours, contact links, verification badge), editable settings, weekly opening hours with breaks and days off, verification workflow (UNVERIFIED → PENDING → VERIFIED/REJECTED, SUSPENDED + reactivation), multi-member data model (`business_members`; UI manages the owner).

**Listings** — services and products, per-listing interaction method (APPOINTMENT / SERVICE_REQUEST / PRODUCT_ORDER), pricing types (fixed, starting, range, custom quote), up to 6 images, flexible service options (grouped, optional per-item quantity/price), product variants (size, colour, price override, tracked stock), pickup/delivery, activate/deactivate/delete, owner-only editing.

**Interaction engine** — one shared engine with: validated state machine, row-locked transitions, event history shown as a timeline, notifications for both sides, provider-only customer contact details, WhatsApp/phone links.
* *Appointments:* generated slots (hours, breaks, days off, lead time, 60-day horizon), availability re-checked in the booking transaction + database unique index, accept / decline / propose another time (customer must accept) / complete, 2-hour customer cancellation rule for confirmed bookings.
* *Service requests:* structured items with quantities, collection location, free-form notes; accept → arrange details by WhatsApp/phone → confirm → complete. No price is assumed.
* *Orders:* variants, quantity, stock reservation/restoration, pickup or delivery; accepted → ready-for-pickup / dispatched → completed, or accepted → completed directly. Nothing auto-completes.

**Customer app** — Home/Discover, Explore (search, filters, sort, pagination, suggestions on empty results), My Activity (tabs for Appointments / Service requests / Orders, active vs history, detail + history + cancel + review + report), Saved, Profile, Notifications, Help & Support (FAQ + report form + report status). No in-app messaging, by design.

**Business dashboard** — navigation adapts to the interaction methods the business actually uses; overview with real counts; listings CRUD; interaction lists with status filters; detail page with workflow buttons; settings (details, hours, days off, verification request).

**Reviews** — one per completed interaction, 1–5 stars + text, rating cache recalculated from visible reviews, reporting, admin hide/restore.

**Admin** — overview stats, users (search, view, suspend/reactivate), businesses (verify/reject/suspend/reactivate, feature), listings (remove/restore with reason), categories + subcategories (create, edit, reorder, activate, delete-only-if-unused), universities, reports (investigate/resolve/dismiss, reporter notified), reviews moderation, stale orders/requests view, promotions settings + creation + pause/resume, homepage announcements, audit log of every admin action.

**Monetisation foundation** — promotion placements (disabled by default), price/day, max concurrent, duration limits, labelled “promoted”, hourly fair rotation, click tracking. No payments.

## Known limitations (nothing below is faked in the UI)
1. **Password-reset emails are not delivered in production** — no email provider is configured (none was approved). In development the link is printed to the API console. Integrate your provider in `server/services/mailer.js`.
2. **Rate limiting is per serverless instance** (memory store). Use a shared store for strict limits.
3. **No image resizing/optimisation** — images are validated (type by file contents, ≤2MB, 100–6000px) and lazy-loaded, but not resized. Vercel limits request bodies to ~4.5MB.
4. **Business team management UI** — the schema supports multiple members and managers; there is no invite/manage-members screen yet.
5. **Promotions:** admin enters a Listing ID by hand for listing placements; min/max days are editable via API only; no self-serve purchase or payments (intentional).
6. **Reviews cannot be edited** by customers; one review per interaction.
7. **Customers can’t edit a submitted request** (cancel and resubmit). Emails can’t be changed from the profile page.
8. **One booking per business per slot** (solo-provider model).
9. **Ranking has no location signal yet**; promotion *CATEGORY_TOP* only appears in category-filtered searches.
10. **Notifications are polled every 45 s** (no push). The notification table is the integration point for push/email later.
11. **Light theme only** (tokens are ready for dark mode).
12. **Dependencies:** Create React App 5 (`react-scripts`) is no longer maintained and reports known `npm audit` advisories in its build toolchain (not shipped to browsers). It was requested explicitly; consider migrating later.
13. Admin tables show the first page of 50 businesses in the promotion form’s picker.

## Testing
**Executed in this environment (all passed):**
* Backend — **83 tests, 7 files** (`npm run test:server`): auth, cookie flags, CSRF, no self-promotion to admin, password reset/change/revocation, business creation & ownership checks, listing validation & cross-business edit attempts, suspended-business rules, appointments (slots, unavailable times, break/time-off, same-slot race → exactly one wins, DB unique index, accept/decline/propose/accept-proposal, invalid transitions, other-customer/other-business access → 404, 2-hour cancel rule), service-request flow, order flow (stock reservation/restoration, last-item race, pickup vs delivery), reviews (only after completion, no duplicates, rating recalculation), reminders, admin permissions & limited admins, verification/suspension, moderation, category/university rules, reports, promotions, search/ranking/filters/pagination/SQL-injection inertness, **database constraints and migration idempotency** (real PostgreSQL engine via PGlite).
* Frontend — **28 tests, 6 files** (`npm run test:web`): route protection, login/register validation, API client (CSRF, errors, no localStorage), booking/request/order forms, shared UI components, formatting & validators.
* `CI=true npm --prefix web run build` — compiled with zero warnings (Vercel builds with CI=true).
* The Vercel entry point (`api/index.js`) was exercised over real HTTP: CSRF enforcement, register → create business → create listing → search, 404 for unknown API routes, 413 for oversized bodies, security headers, and the safe configuration error when production variables are missing.

**NOT executed (needs your credentials/accounts or a browser):**
* Migrations against a real **Supabase** database and the Supabase **pooler** connection.
* Supabase **Storage** uploads (only the local provider and the image validator were tested).
* A real **Vercel deployment** (rewrites, function bundling via `includeFiles`, cron).
* True multi-connection concurrency on PostgreSQL. PGlite runs one connection, so concurrency tests prove the application-level checks and the unique index, not real row-lock timing; the code uses `SELECT … FOR UPDATE`, atomic stock `UPDATE … WHERE stock >= n`, and the unique index, which are the standard safe patterns.
* Visual QA in real browsers/devices (layouts were written mobile-first with a bottom tab bar, but have not been looked at on screen), accessibility audit with assistive tech, performance profiling, load testing.
* Email delivery (not implemented).

## Verification checklist after your first deploy
1. `GET /api/health` → 200.
2. Register → refresh → still signed in (cookie works on your domain).
3. Create a business, upload a profile image (confirms Supabase Storage).
4. `npm run create-admin`, sign in, open `/admin`.
5. Create a listing, book it from a second account, accept it, complete it, review it.
6. In Vercel → Cron, confirm `/api/jobs/reminders` is registered and `CRON_SECRET` is set.
