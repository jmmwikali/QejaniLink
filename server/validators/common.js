'use strict';
const { z } = require('zod');
const { normalizeKenyanPhone } = require('../utils/strings');

const uuid = z.string().uuid('Invalid id');
const trimmed = (min, max, label = 'Value') => z.string({ required_error: `${label} is required` }).trim().min(min, `${label} must be at least ${min} characters`).max(max, `${label} must be at most ${max} characters`);
const optionalText = (max) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));
const phone = z.string().trim().refine((v) => !!normalizeKenyanPhone(v), 'Enter a valid Kenyan phone number (e.g. 0712 345 678)').transform(normalizeKenyanPhone);
const optionalPhone = z.union([z.literal(''), z.null(), z.undefined(), phone]).transform((v) => v || null);
const password = z.string().min(8, 'Password must be at least 8 characters').max(100).regex(/[A-Za-z]/, 'Password needs at least one letter').regex(/\d/, 'Password needs at least one number');
const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(200);
const money = z.coerce.number().min(0).max(100000000);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');
const isoDate = z.string().datetime({ offset: true, message: 'Invalid date/time' });
/** An image reference produced by our own upload endpoint: an absolute http(s) URL (Supabase) or a /uploads/ path (local dev).
 *  Ownership is verified separately by storage.isOwnUrl(); this only rejects malformed or dangerous values (javascript:, data:, ..). */
const imageRef = z.string().trim().max(500).refine((v) => (/^https?:\/\/[^\s]+$/i.test(v) || /^\/uploads\/[\w\-./]+$/.test(v)) && !v.includes('..'), 'Invalid image');
const idParams = z.object({ id: uuid });
const pageQuery = { page: z.coerce.number().int().min(1).optional(), pageSize: z.coerce.number().int().min(1).max(50).optional() };

module.exports = { imageRef, z, uuid, trimmed, optionalText, phone, optionalPhone, password, email, money, dateStr, isoDate, idParams, pageQuery };