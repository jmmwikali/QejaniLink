'use strict';
const router = require('express').Router();
const admin = require('../services/adminService');
const promotions = require('../services/promotionService');
const { requireAdmin } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { z, uuid, idParams, trimmed, optionalText, money, isoDate } = require('../validators/common');
const { ok, created, asyncHandler, parsePage, pageMeta } = require('../utils/http');

// Every admin route requires an authenticated ADMIN; each group also requires its permission key (or '*').
const page = (req) => parsePage(req.query, { defaultSize: 20 });
const list = (fn) => asyncHandler(async (req, res) => { const p = page(req); const r = await fn(req, p); ok(res, { items: r.items, pagination: pageMeta(p.page, p.pageSize, r.total) }); });

router.get('/stats', requireAdmin(), asyncHandler(async (req, res) => ok(res, await admin.stats())));

// users
router.get('/users', requireAdmin('users'), list((req, p) => admin.listUsers(req.query, p)));
router.get('/users/:id', requireAdmin('users'), validate(idParams, 'params'), asyncHandler(async (req, res) => ok(res, { user: await admin.getUser(req.params.id) })));
const statusBody = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']), reason: optionalText(300) }).strict();
router.patch('/users/:id/status', requireAdmin('users'), validate(idParams, 'params'), validate(statusBody), asyncHandler(async (req, res) => { await admin.setUserStatus(req, req.params.id, req.valid.body.status, req.valid.body.reason); ok(res, {}, 'Account updated'); }));

// businesses
router.get('/businesses', requireAdmin('businesses'), list((req, p) => admin.listBusinesses(req.query, p)));
router.post('/businesses/:id/decision', requireAdmin('businesses'), validate(idParams, 'params'),
  validate(z.object({ decision: z.enum(['VERIFY', 'REJECT', 'SUSPEND', 'REACTIVATE']), note: optionalText(500) }).strict()),
  asyncHandler(async (req, res) => { await admin.decideVerification(req, req.params.id, req.valid.body.decision, req.valid.body.note); ok(res, {}, 'Business updated'); }));
router.patch('/businesses/:id/featured', requireAdmin('homepage'), validate(idParams, 'params'), validate(z.object({ featured: z.boolean() }).strict()),
  asyncHandler(async (req, res) => { await admin.setFeatured(req, req.params.id, req.valid.body.featured); ok(res, {}, 'Updated'); }));

// listings
router.get('/listings', requireAdmin('listings'), list((req, p) => admin.listListings(req.query, p)));
router.post('/listings/:id/moderate', requireAdmin('listings'), validate(idParams, 'params'), validate(z.object({ decision: z.enum(['REMOVE', 'RESTORE']), note: optionalText(500) }).strict()),
  asyncHandler(async (req, res) => { await admin.moderateListing(req, req.params.id, req.valid.body.decision, req.valid.body.note); ok(res, {}, 'Listing updated'); }));

// categories
const catBody = { name: trimmed(2, 60, 'Name'), description: optionalText(300), kind: z.enum(['SERVICE', 'PRODUCT', 'BOTH']).default('BOTH'), isFeatured: z.boolean().optional(), isActive: z.boolean().optional() };
router.get('/categories', requireAdmin('categories'), asyncHandler(async (req, res) => ok(res, { categories: await require('../services/catalogService').listCategories({ includeInactive: true }) })));
router.post('/categories', requireAdmin('categories'), validate(z.object(catBody).omit({ isActive: true }).strict()), asyncHandler(async (req, res) => created(res, { id: await admin.createCategory(req, req.valid.body) })));
router.put('/categories/reorder', requireAdmin('categories'), validate(z.object({ ids: z.array(uuid).min(1).max(200) }).strict()), asyncHandler(async (req, res) => { await admin.reorderCategories(req, req.valid.body.ids); ok(res, {}, 'Order saved'); }));
router.patch('/categories/:id', requireAdmin('categories'), validate(idParams, 'params'), validate(z.object(catBody).partial().strict()), asyncHandler(async (req, res) => { await admin.updateCategory(req, req.params.id, req.valid.body); ok(res, {}, 'Category updated'); }));
router.delete('/categories/:id', requireAdmin('categories'), validate(idParams, 'params'), asyncHandler(async (req, res) => { await admin.deleteCategory(req, req.params.id); ok(res, {}, 'Category deleted'); }));
router.post('/categories/:id/subcategories', requireAdmin('categories'), validate(idParams, 'params'), validate(z.object({ name: trimmed(2, 60, 'Name') }).strict()), asyncHandler(async (req, res) => created(res, { id: await admin.createSubcategory(req, req.params.id, req.valid.body) })));
router.patch('/subcategories/:id', requireAdmin('categories'), validate(idParams, 'params'), validate(z.object({ name: trimmed(2, 60, 'Name').optional(), isActive: z.boolean().optional() }).strict()), asyncHandler(async (req, res) => { await admin.updateSubcategory(req, req.params.id, req.valid.body); ok(res, {}, 'Updated'); }));
router.delete('/subcategories/:id', requireAdmin('categories'), validate(idParams, 'params'), asyncHandler(async (req, res) => { await admin.deleteSubcategory(req, req.params.id); ok(res, {}, 'Deleted'); }));

// universities
const uniBody = { name: trimmed(2, 120, 'Name'), shortName: optionalText(20), city: optionalText(60), isActive: z.boolean().optional() };
router.get('/universities', requireAdmin('universities'), asyncHandler(async (req, res) => ok(res, { universities: await require('../services/catalogService').listUniversities({ includeInactive: true }) })));
router.post('/universities', requireAdmin('universities'), validate(z.object(uniBody).omit({ isActive: true }).strict()), asyncHandler(async (req, res) => created(res, { id: await admin.createUniversity(req, req.valid.body) })));
router.patch('/universities/:id', requireAdmin('universities'), validate(idParams, 'params'), validate(z.object(uniBody).partial().strict()), asyncHandler(async (req, res) => { await admin.updateUniversity(req, req.params.id, req.valid.body); ok(res, {}, 'University updated'); }));

// reports & reviews
router.get('/reports', requireAdmin('reports'), list((req, p) => admin.listReports(req.query, p)));
router.post('/reports/:id/resolve', requireAdmin('reports'), validate(idParams, 'params'), validate(z.object({ status: z.enum(['INVESTIGATING', 'RESOLVED', 'DISMISSED']), note: optionalText(1000) }).strict()), asyncHandler(async (req, res) => { await admin.resolveReport(req, req.params.id, req.valid.body); ok(res, {}, 'Report updated'); }));
router.get('/reviews', requireAdmin('reports'), list((req, p) => admin.listReviews(req.query, p)));
router.post('/reviews/:id/moderate', requireAdmin('reports'), validate(idParams, 'params'), validate(z.object({ status: z.enum(['VISIBLE', 'HIDDEN']), note: optionalText(500) }).strict()), asyncHandler(async (req, res) => { await admin.moderateReview(req, req.params.id, req.valid.body); ok(res, {}, 'Review updated'); }));

// promotions
router.get('/promotions/settings', requireAdmin('promotions'), asyncHandler(async (req, res) => ok(res, { settings: await promotions.getSettings() })));
router.patch('/promotions/settings/:placement', requireAdmin('promotions'), validate(z.object({ label: trimmed(2, 30).optional(), isEnabled: z.boolean().optional(), pricePerDay: money.optional(), maxActive: z.coerce.number().int().min(0).max(50).optional(), minDays: z.coerce.number().int().min(1).max(365).optional(), maxDays: z.coerce.number().int().min(1).max(365).optional() }).strict()),
  asyncHandler(async (req, res) => { await promotions.updateSettings(req.params.placement, req.valid.body); await require('../utils/audit').audit(req, 'PROMOTION_SETTINGS_UPDATED', 'PLACEMENT', req.params.placement, req.valid.body); ok(res, {}, 'Settings saved'); }));
router.get('/promotions', requireAdmin('promotions'), asyncHandler(async (req, res) => ok(res, { promotions: await promotions.listPromotions(page(req)) })));
router.post('/promotions', requireAdmin('promotions'), validate(z.object({ businessId: uuid, listingId: uuid.nullable().optional(), placement: z.enum(['HOME_FEATURED_BUSINESS', 'HOME_PROMOTED_LISTING', 'CATEGORY_TOP', 'SEARCH_BOOST']), startsAt: isoDate, endsAt: isoDate, note: optionalText(300) }).strict()),
  asyncHandler(async (req, res) => { const id = await promotions.createPromotion(req.user, req.valid.body); await require('../utils/audit').audit(req, 'PROMOTION_CREATED', 'PROMOTION', id, req.valid.body); created(res, { id }); }));
router.patch('/promotions/:id', requireAdmin('promotions'), validate(idParams, 'params'), validate(z.object({ status: z.enum(['ACTIVE', 'PAUSED', 'ENDED']) }).strict()),
  asyncHandler(async (req, res) => { await promotions.setPromotionStatus(req.params.id, req.valid.body.status); await require('../utils/audit').audit(req, 'PROMOTION_' + req.valid.body.status, 'PROMOTION', req.params.id); ok(res, {}, 'Promotion updated'); }));

// homepage announcements
const annBody = z.object({ title: trimmed(2, 120, 'Title'), body: z.string().trim().max(500).default(''), link: optionalText(300), isActive: z.boolean().default(true), startsAt: isoDate.nullable().optional(), endsAt: isoDate.nullable().optional(), sortOrder: z.coerce.number().int().min(0).max(1000).default(0) }).strict();
router.get('/announcements', requireAdmin('homepage'), asyncHandler(async (req, res) => ok(res, { announcements: await admin.listAnnouncements() })));
router.post('/announcements', requireAdmin('homepage'), validate(annBody), asyncHandler(async (req, res) => created(res, { id: await admin.saveAnnouncement(req, null, req.valid.body) })));
router.put('/announcements/:id', requireAdmin('homepage'), validate(idParams, 'params'), validate(annBody), asyncHandler(async (req, res) => ok(res, { id: await admin.saveAnnouncement(req, req.params.id, req.valid.body) })));
router.delete('/announcements/:id', requireAdmin('homepage'), validate(idParams, 'params'), asyncHandler(async (req, res) => { await admin.deleteAnnouncement(req, req.params.id); ok(res, {}, 'Deleted'); }));

// audit + stale
router.get('/audit-logs', requireAdmin('audit'), list((req, p) => admin.listAudit(p)));
router.get('/stale-interactions', requireAdmin('reports'), list((req, p) => admin.listStale(p)));

module.exports = router;
