# REST API overview
Base path `/api`. JSON in/out. Send `X-CSRF-Token` (value of the `ql_csrf` cookie, obtained from `GET /api/auth/csrf`) on every non-GET request. Auth is the HttpOnly `ql_session` cookie.

| Area | Endpoints |
|---|---|
| Health | `GET /health` |
| Auth | `GET /auth/csrf` · `POST /auth/register` · `POST /auth/login` · `POST /auth/logout` · `POST /auth/logout-all` · `GET/PATCH /auth/me` · `POST /auth/change-password` · `POST /auth/forgot-password` · `POST /auth/reset-password` |
| Catalogue | `GET /universities` · `GET /categories` · `GET /home` · `GET /search?q&kind&universityId&categoryId&subcategoryId&businessId&type&method&minPrice&maxPrice&minRating&sort&page&pageSize` |
| Businesses | `GET /businesses/mine` · `POST /businesses` · `GET /businesses/:slugOrId` · `GET/PATCH /businesses/:id/manage|:id` · `PUT /businesses/:id/hours` · `POST /businesses/:id/request-verification` · `GET /businesses/:id/dashboard|listings|reviews` |
| Listings | `POST /listings` · `GET /listings/:id` · `GET /listings/:id/manage` · `GET /listings/:id/slots?date=YYYY-MM-DD` · `PATCH/DELETE /listings/:id` |
| Interactions | `POST /appointments` · `POST /service-requests` · `POST /orders` · `GET /interactions/mine` · `GET /interactions/business/:businessId` · `GET /interactions/:id` · `POST /interactions/:id/actions` (`ACCEPT, DECLINE, CANCEL, COMPLETE, PROPOSE_TIME, ACCEPT_PROPOSAL, DECLINE_PROPOSAL, CONFIRM, MARK_READY, DISPATCH`) |
| Engagement | `POST /reviews` · `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/read-all|:id/read` · `GET/PUT/DELETE /saved…` · `POST /reports`, `GET /reports/mine` · `POST /promotions/:id/events` · `POST /uploads?kind=` (multipart `file`) |
| Admin | `/admin/stats|users|businesses|listings|categories|subcategories|universities|reports|reviews|promotions|announcements|audit-logs|stale-interactions` (all require an ADMIN with the matching permission) |
| Jobs | `GET /jobs/reminders` (Bearer `CRON_SECRET`) |
