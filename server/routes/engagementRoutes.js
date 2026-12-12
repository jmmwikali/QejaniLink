'use strict';
const express = require('express');
const multer = require('multer');
const c = require('../controllers/engagementController');
const iv = require('../validators/interaction');
const { z, uuid, idParams, trimmed, optionalText } = require('../validators/common');
const { validate } = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { uploadLimiter, writeLimiter } = require('../middleware/rateLimit');
const config = require('../config/env');

const appointments = express.Router();
appointments.post('/', requireAuth, writeLimiter, validate(iv.appointment), c.createAppointment);
const serviceRequests = express.Router();
serviceRequests.post('/', requireAuth, writeLimiter, validate(iv.serviceRequest), c.createServiceRequest);
const orders = express.Router();
orders.post('/', requireAuth, writeLimiter, validate(iv.order), c.createOrder);

const interactions = express.Router();
interactions.use(requireAuth);
interactions.get('/mine', validate(iv.listQuery, 'query'), c.mine);
interactions.get('/business/:id', validate(idParams, 'params'), validate(iv.listQuery, 'query'), c.forBusiness);
interactions.get('/:id', validate(idParams, 'params'), c.getInteraction);
interactions.post('/:id/actions', writeLimiter, validate(idParams, 'params'), validate(iv.action), c.act);

const reviews = express.Router();
reviews.post('/', requireAuth, writeLimiter, validate(z.object({ interactionId: uuid, rating: z.coerce.number().int().min(1).max(5), body: z.string().trim().max(1500).default('') }).strict()), c.createReview);

const notifications = express.Router();
notifications.use(requireAuth);
notifications.get('/', c.notifications);
notifications.get('/unread-count', c.unreadCount);
notifications.post('/read-all', c.readAll);
notifications.post('/:id/read', validate(idParams, 'params'), c.readOne);

const reports = express.Router();
reports.use(requireAuth);
reports.get('/mine', c.myReports);
reports.post('/', writeLimiter, validate(z.object({
  targetType: z.enum(['BUSINESS', 'LISTING', 'REVIEW', 'INTERACTION', 'USER', 'OTHER']), targetId: uuid.optional().nullable(), interactionId: uuid.optional().nullable(),
  reason: trimmed(3, 120, 'Reason'), details: z.string().trim().max(2000).default(''),
}).strict()), c.createReport);

const promotions = express.Router();
promotions.post('/:id/events', validate(idParams, 'params'), validate(z.object({ type: z.enum(['CLICK']) }).strict()), c.promoEvent);

const upload = express.Router();
const mem = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.storage.maxBytes, files: 1 } });
upload.post('/', requireAuth, uploadLimiter, mem.single('file'), c.upload);

module.exports = { appointments, serviceRequests, orders, interactions, reviews, notifications, reports, promotions, upload };
