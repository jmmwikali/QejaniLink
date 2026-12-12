# QejaniLink

**Your campus. Your people. Your marketplace.**
A campus business discovery and marketplace platform: students and the wider university community discover businesses, then book appointments, send service requests or order products. Businesses manage everything from one dashboard; admins moderate the platform.

| Layer | Technology |
|---|---|
| Frontend | React 18, **Create React App**, JavaScript, React Router 6, plain CSS with design tokens |
| Backend | Node.js, Express, JavaScript, REST. Runs locally as Express and on Vercel as a serverless function |
| Database | PostgreSQL (Supabase) via `pg`, numbered SQL migrations, no ORM |
| Hosting | One Vercel project: CRA build + `/api` serverless function |

> Read [docs/FEATURES.md](docs/FEATURES.md) for exactly what is implemented, what is not, and what has/hasn’t been tested.

---

## 1. First-time setup (local)

**Prerequisites:** Node.js 18+ and a Supabase project (free tier is fine) *or* any PostgreSQL 14+.

```bash
# 1. Install everything (root + web)
npm run install:all

# 2. Configure environment
cp .env.example .env
#    then edit .env: set DATABASE_URL (see "Database setup") — everything else has working dev defaults

# 3. Create tables and load reference data + demo data (dev only)
npm run migrate
npm run seed                 # universities, categories + FICTIONAL demo dataset (refuses to run in production)

# 4. Start API (http://localhost:4000) and web app (http://localhost:3000) together
npm run dev
```

Open http://localhost:3000. `npm run seed` loads 25 customers, 25 businesses and 1 admin with about two months of **fictional** history. Every account uses the password `@Hypnos009#`.

| Account | Role |
|---|---|
| `admin@qejanilink.com` | Super admin |
| `wanjiku.kamau@example.com` | Customer |
| `esther.njeri@example.com` | Business owner (appointments) |
| `peter.mwangi@example.com` | Business owner (service requests) |
| `nancy.kwamboka@example.com` | Business owner (product orders) |

On a database that already has users, run `npm run seed -- --reset`. This **deletes every user and all activity** (universities and categories are kept). For a remote development database the script also asks you to set `SEED_ALLOW_REMOTE`. Change these passwords before anyone else can reach the site.

The CRA dev server proxies `/api` and `/uploads` to the local API (`web/package.json` → `"proxy"`), so cookies and CSRF behave exactly like production (same origin).

### Database setup
1. Supabase → **Project Settings → Database → Connection string**.
2. For local development and running migrations, the **direct** string (port 5432) or the pooler string both work. Put it in `.env` as `DATABASE_URL`.
3. `npm run migrate` applies `database/migrations/*.sql` in order and records them in `schema_migrations`. It is safe to re-run.
4. Never run `npm run seed` against your production database. For production, load only reference data: `npm run seed:reference`.

### Image storage
Local development stores uploads in `./uploads` (`STORAGE_PROVIDER=local`). For production use Supabase Storage (free tier):
1. Supabase → **Storage → New bucket** named `qejanilink-media`, set to **Public**.
2. Set `STORAGE_PROVIDER=supabase`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (Settings → API → *service_role*, **secret**), `STORAGE_BUCKET`.

## 2. Creating the first administrator
There is deliberately **no** web route or self-service way to become an admin. Run once, from a trusted machine, pointed at the target database:

```bash
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a-long-passphrase-1' ADMIN_NAME='Your Name' npm run create-admin
```
If an account with that email already exists it is promoted instead. Further admins can be promoted the same way; per-area permissions (`users`, `businesses`, `listings`, `categories`, `universities`, `reports`, `promotions`, `homepage`, `audit`) live in `users.admin_permissions` (`*` = everything).

## 3. Scripts

| Command | What it does |
|---|---|
| `npm run dev` | API (node --watch) + CRA dev server together |
| `npm run build` | Production build of the web app → `web/build` |
| `npm test` | Backend (Jest + Supertest + in-process PostgreSQL) then frontend (Jest + Testing Library) |
| `npm run test:server` / `npm run test:web` | One side only |
| `npm run migrate` | Apply pending SQL migrations |
| `npm run seed [-- --reset]` / `npm run seed:reference` | Demo dataset + reference data / reference data only |
| `npm run create-admin` | Create or promote the first admin |

## 4. Deploying to Vercel
1. Push this folder to a Git repository and **Import** it in Vercel (framework preset: *Other*; `vercel.json` supplies install/build/output).
2. Add environment variables (Settings → Environment Variables) — see `.env.example`. Minimum for production:
   `DATABASE_URL` (Supabase **transaction pooler**, port 6543), `JWT_SECRET` (32+ random chars), `STORAGE_PROVIDER=supabase`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `STORAGE_BUCKET`, `APP_BASE_URL`, `FRONTEND_URL`, `CORS_ORIGINS`, `CRON_SECRET`.
3. Run migrations and reference seed **once** from your computer against the production database:
   `DATABASE_URL='…' npm run migrate && DATABASE_URL='…' npm run seed:reference`, then `npm run create-admin` (same `DATABASE_URL`).
4. Deploy. Visit `https://<your-app>.vercel.app/api/health` — you should see `{"success":true,…}`. If a required variable is missing, the API answers with a clear configuration error naming it.

How routing works (`vercel.json`): `/api/*` is rewritten to the serverless function `api/index.js` (which exports the Express app), every other non-file path falls back to the SPA `index.html`, static assets are served from `web/build`. The daily Vercel Cron call to `/api/jobs/reminders` nudges providers about stale requests (never changes statuses).

> ⚠️ The Vercel configuration was written to Vercel’s documented model and the handler was exercised locally over real HTTP, but **it has not been deployed from this environment**. Check `/api/health` and one login after your first deploy; see “Verification checklist” in [docs/FEATURES.md](docs/FEATURES.md).

## 5. Project layout
```
api/index.js          Vercel serverless entry (exports the Express app)
server/               Express app: config, routes -> controllers -> services -> (SQL), middleware, validators, jobs
web/                  Create React App frontend
database/             migrations/ (numbered SQL), seeds/ (reference + dev), migrate.js
scripts/createAdmin.js
tests/                Backend tests (unit, integration)
docs/                 ARCHITECTURE.md, FEATURES.md, API.md
vercel.json  .env.example  package.json
```
More: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/API.md](docs/API.md) · [database/README.md](database/README.md)

## 6. Testing
```bash
npm test
```
Backend tests run the **real SQL migrations and real Express app** against an in-process PostgreSQL (PGlite) — no external services or credentials needed. They cover auth, authorisation, validation, all three workflows, double-booking, stock, reviews, admin permissions, discovery and database constraints. Frontend tests cover route protection, form validation, booking forms and the API client. See [docs/FEATURES.md](docs/FEATURES.md#testing) for what is *not* covered.
# QejaniLink
