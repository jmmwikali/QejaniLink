'use strict';
const router = require('express').Router();
const c = require('../controllers/authController');
const v = require('../validators/auth');
const { validate } = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');

router.get('/csrf', c.csrf);
router.post('/register', authLimiter, validate(v.register), c.register);
router.post('/login', authLimiter, validate(v.login), c.login);
router.post('/logout', c.logout);
router.post('/logout-all', requireAuth, c.logoutEverywhere);
router.get('/me', c.me);
router.patch('/me', requireAuth, validate(v.updateProfile), c.updateMe);
router.post('/change-password', requireAuth, authLimiter, validate(v.changePassword), c.changePassword);
router.post('/forgot-password', authLimiter, validate(v.forgot), c.forgot);
router.post('/reset-password', authLimiter, validate(v.reset), c.reset);
module.exports = router;
