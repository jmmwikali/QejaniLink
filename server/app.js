'use strict';
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const config = require('./config/env');
const { csrf } = require('./middleware/csrf');
const { attachUser } = require('./middleware/auth');
const { apiLimiter } = require('./middleware/rateLimit');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const { ok } = require('./utils/http');

const authRoutes = require('./routes/authRoutes');
const { catalogRouter, bizRouter, listRouter, savedRouter } = require('./routes/marketplaceRoutes');
const e = require('./routes/engagementRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();
app.set('trust proxy', 1); // Vercel sits behind a proxy; needed for correct IPs in rate limiting / audit logs
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin(origin, cb) { if (!origin || config.corsOrigins.includes(origin)) return cb(null, true); cb(null, false); },
  credentials: true, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
}));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

if (config.storage.provider === 'local') app.use('/uploads', express.static(path.join(__dirname, '../uploads'), { maxAge: '1d' }));

// Cron endpoint: authenticated by a bearer secret (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`), so it sits before CSRF.
app.get('/api/jobs/reminders', async (req, res, next) => {
  try {
    if (!config.cronSecret || req.get('authorization') !== `Bearer ${config.cronSecret}`) return res.status(401).json({ success: false, message: 'Unauthorized' });
    ok(res, { reminded: await require('./jobs/reminders').run() });
  } catch (err) { next(err); }
});

app.get('/api/health', (req, res) => ok(res, { status: 'ok', time: new Date().toISOString() }));

app.use('/api', apiLimiter, csrf, attachUser);
app.use('/api/auth', authRoutes);
app.use('/api', catalogRouter);
app.use('/api/businesses', bizRouter);
app.use('/api/listings', listRouter);
app.use('/api/saved', savedRouter);
app.use('/api/appointments', e.appointments);
app.use('/api/service-requests', e.serviceRequests);
app.use('/api/orders', e.orders);
app.use('/api/interactions', e.interactions);
app.use('/api/reviews', e.reviews);
app.use('/api/notifications', e.notifications);
app.use('/api/reports', e.reports);
app.use('/api/promotions', e.promotions);
app.use('/api/uploads', e.upload);
app.use('/api/admin', adminRoutes);

app.use('/api', notFoundHandler);
app.use(errorHandler);

module.exports = app;
