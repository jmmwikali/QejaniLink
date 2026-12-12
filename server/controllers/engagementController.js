'use strict';
const { ok, created, asyncHandler, parsePage, pageMeta } = require('../utils/http');
const interactions = require('../services/interactionService');
const reviews = require('../services/reviewService');
const notifications = require('../services/notificationService');
const reports = require('../services/reportService');
const promotions = require('../services/promotionService');
const storage = require('../services/storage');
const { badRequest } = require('../utils/http');

exports.createAppointment = asyncHandler(async (req, res) => created(res, { interaction: await interactions.createAppointment(req.user, req.valid.body) }, 'Appointment request sent'));
exports.createServiceRequest = asyncHandler(async (req, res) => created(res, { interaction: await interactions.createServiceRequest(req.user, req.valid.body) }, 'Service request sent'));
exports.createOrder = asyncHandler(async (req, res) => created(res, { interaction: await interactions.createOrder(req.user, req.valid.body) }, 'Order placed'));
exports.getInteraction = asyncHandler(async (req, res) => ok(res, { interaction: await interactions.getForUser(req.user, req.params.id) }));
exports.act = asyncHandler(async (req, res) => ok(res, { interaction: await interactions.applyAction(req.user, req.params.id, req.valid.body) }, 'Updated'));
exports.mine = asyncHandler(async (req, res) => {
  const p = parsePage(req.valid.query, { defaultSize: 10 });
  const r = await interactions.listMine(req.user, req.valid.query, p);
  ok(res, { interactions: r.items, pagination: pageMeta(p.page, p.pageSize, r.total) });
});
exports.forBusiness = asyncHandler(async (req, res) => {
  const p = parsePage(req.valid.query, { defaultSize: 15 });
  const r = await interactions.listForBusiness(req.user, req.params.id, req.valid.query, p);
  ok(res, { interactions: r.items, pagination: pageMeta(p.page, p.pageSize, r.total) });
});

exports.createReview = asyncHandler(async (req, res) => created(res, { review: await reviews.create(req.user, req.valid.body) }, 'Thanks for your review'));

exports.notifications = asyncHandler(async (req, res) => {
  const p = parsePage(req.query, { defaultSize: 20 });
  const r = await notifications.list(req.user.id, { ...p, unreadOnly: req.query.unread === 'true' });
  ok(res, { notifications: r.items, unread: r.unread, pagination: pageMeta(p.page, p.pageSize, r.total) });
});
exports.unreadCount = asyncHandler(async (req, res) => ok(res, { unread: await notifications.unreadCount(req.user.id) }));
exports.readOne = asyncHandler(async (req, res) => { await notifications.markRead(req.user.id, req.params.id); ok(res, {}); });
exports.readAll = asyncHandler(async (req, res) => { await notifications.markAllRead(req.user.id); ok(res, {}); });

exports.createReport = asyncHandler(async (req, res) => created(res, { report: await reports.create(req.user, req.valid.body) }, 'Report received. Our team will review it.'));
exports.myReports = asyncHandler(async (req, res) => ok(res, { reports: await reports.listMine(req.user.id) }));

exports.promoEvent = asyncHandler(async (req, res) => { await promotions.recordEvent(req.params.id, req.valid.body.type); ok(res, {}); });

exports.upload = asyncHandler(async (req, res) => {
  if (!req.file) throw badRequest('Choose an image to upload');
  const folder = { avatar: 'avatars', profile: 'business', cover: 'business', listing: 'listings' }[req.query.kind] || 'misc';
  const out = await storage.saveImage(req.file.buffer, folder);
  created(res, out, 'Image uploaded');
});
