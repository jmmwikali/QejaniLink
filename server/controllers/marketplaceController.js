'use strict';
const { ok, created, asyncHandler, parsePage, pageMeta } = require('../utils/http');
const catalog = require('../services/catalogService');
const business = require('../services/businessService');
const listing = require('../services/listingService');
const discovery = require('../services/discoveryService');
const availability = require('../services/availabilityService');
const reviews = require('../services/reviewService');
const saved = require('../services/savedService');

exports.universities = asyncHandler(async (req, res) => ok(res, { universities: await catalog.listUniversities() }));
exports.categories = asyncHandler(async (req, res) => ok(res, { categories: await catalog.listCategories() }));
exports.home = asyncHandler(async (req, res) => ok(res, await discovery.home({ universityId: req.query.universityId && /^[0-9a-f-]{36}$/i.test(req.query.universityId) ? req.query.universityId : undefined })));
exports.search = asyncHandler(async (req, res) => {
  const paging = parsePage(req.valid.query, { defaultSize: 12 });
  const { page, pageSize, ...params } = req.valid.query;
  const out = await discovery.search(params, paging);
  const total = Math.max(out.listings ? out.listings.total : 0, params.kind === 'businesses' && out.businesses ? out.businesses.total : 0);
  ok(res, { ...out, pagination: pageMeta(paging.page, paging.pageSize, total) });
});

exports.createBusiness = asyncHandler(async (req, res) => created(res, { business: await business.create(req.user, req.valid.body) }, 'Business created'));
exports.myBusinesses = asyncHandler(async (req, res) => ok(res, { businesses: await business.listMine(req.user) }));
exports.getBusiness = asyncHandler(async (req, res) => ok(res, { business: await business.getPublic(req.params.idOrSlug, req.user) }));
exports.getOwnedBusiness = asyncHandler(async (req, res) => ok(res, { business: await business.getOwned(req.user, req.params.id) }));
exports.updateBusiness = asyncHandler(async (req, res) => ok(res, { business: await business.update(req.user, req.params.id, req.valid.body) }, 'Business updated'));
exports.setHours = asyncHandler(async (req, res) => ok(res, { business: await business.setHours(req.user, req.params.id, req.valid.body) }, 'Hours saved'));
exports.requestVerification = asyncHandler(async (req, res) => ok(res, { business: await business.requestVerification(req.user, req.params.id) }, 'Verification requested'));
exports.dashboard = asyncHandler(async (req, res) => ok(res, await business.dashboard(req.user, req.params.id)));
exports.businessListings = asyncHandler(async (req, res) => ok(res, { listings: await listing.listForBusiness(req.user, req.params.id) }));
exports.businessReviews = asyncHandler(async (req, res) => {
  const p = parsePage(req.query, { defaultSize: 10 });
  const r = await reviews.listForBusiness(req.params.id, p);
  ok(res, { reviews: r.items, pagination: pageMeta(p.page, p.pageSize, r.total) });
});

exports.createListing = asyncHandler(async (req, res) => created(res, { listing: await listing.create(req.user, req.valid.body) }, 'Listing created'));
exports.updateListing = asyncHandler(async (req, res) => ok(res, { listing: await listing.update(req.user, req.params.id, req.valid.body) }, 'Listing updated'));
exports.deleteListing = asyncHandler(async (req, res) => { await listing.remove(req.user, req.params.id); ok(res, {}, 'Listing removed'); });
exports.getListing = asyncHandler(async (req, res) => ok(res, { listing: await listing.getPublic(req.params.id, req.user) }));
exports.getOwnedListing = asyncHandler(async (req, res) => ok(res, { listing: await listing.getForOwner(req.user, req.params.id) }));
exports.slots = asyncHandler(async (req, res) => ok(res, { date: req.query.date, slots: await availability.getSlotsForListing(req.params.id, String(req.query.date || '')) }));

exports.savedList = asyncHandler(async (req, res) => ok(res, await saved.list(req.user.id)));
exports.saveBusiness = asyncHandler(async (req, res) => { await saved.setBusiness(req.user.id, req.params.id, true); ok(res, {}, 'Saved'); });
exports.unsaveBusiness = asyncHandler(async (req, res) => { await saved.setBusiness(req.user.id, req.params.id, false); ok(res, {}, 'Removed from saved'); });
exports.saveListing = asyncHandler(async (req, res) => { await saved.setListing(req.user.id, req.params.id, true); ok(res, {}, 'Saved'); });
exports.unsaveListing = asyncHandler(async (req, res) => { await saved.setListing(req.user.id, req.params.id, false); ok(res, {}, 'Removed from saved'); });
