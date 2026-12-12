# Database

PostgreSQL (Supabase). Schema is managed only by the numbered files in `migrations/`, applied in order by `npm run migrate` and tracked in `schema_migrations`. **Never edit a migration that has already been applied anywhere** — add a new numbered file instead.

| Migration | Contents |
|---|---|
| `001_core_identity.sql` | universities, users (+ roles, admin permissions, token_version), password_reset_tokens, categories, subcategories |
| `002_businesses.sql` | businesses (verification status, rating cache, soft delete), business_members, business_universities, business_hours, business_time_off |
| `003_listings.sql` | listings (type/method/pricing checks), listing_images, service_options, product_variants |
| `004_interactions.sql` | interactions (shared), appointment_details, service_request_details, product_orders, interaction_items, interaction_events |
| `005_engagement.sql` | saved_businesses, saved_listings, reviews, notifications, reports |
| `006_admin_promotions.sql` | promotion_settings, promotions, promotion_events, announcements, admin_audit_logs |

## Design notes
* **Timestamps are `timestamptz` (UTC).** The UI converts to East Africa Time. Weekly business hours are `time` values interpreted as EAT.
* **Double-booking protection is in the database:** `UNIQUE (business_id, starts_at) WHERE slot_active` on `appointment_details`. The service layer also re-validates availability inside the booking transaction.
* **History is protected:** interactions reference users/businesses with `ON DELETE RESTRICT`; listings use soft delete and interactions keep a `listing_title` snapshot; reviews are `RESTRICT`ed on interactions.
* **Categories can’t break listings:** `ON DELETE RESTRICT` on category references; the admin UI deactivates instead of deleting categories in use.
* **Stock** lives on `product_variants.stock` (`NULL` = untracked). Reservation is an atomic `UPDATE … WHERE stock >= qty`; `interaction_items.stock_reserved` ensures stock is returned exactly once.
* **RLS:** the backend connects with a service credential, which bypasses Supabase Row Level Security. All authorisation is enforced in the API; do not rely on RLS here. Do not expose Supabase’s auto-generated REST API for these tables (leave public-schema access disabled / unused).

## Seeds
* `seeds/reference.js` — universities and categories/subcategories. Idempotent and safe for production (also fully editable in the admin dashboard).
* `seeds/dev.js` + `seeds/devData.js` — **fictional** demo users, businesses, listings and history. Destructive (`--reset` required on a non-empty database), transactional, deterministic, refuses to run when `NODE_ENV=production`. Optional demo images: `uploads/demo/<business-slug>/{cover,logo,<listing-title-slug>}.{jpg,png,webp}` (local storage only).
