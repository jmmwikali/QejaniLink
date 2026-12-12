'use strict';
const { ZodError } = require('zod');
const multer = require('multer');
const config = require('../config/env');

function notFoundHandler(req, res) {
  res.status(404).json({ success: false, message: 'Route not found' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return res.status(422).json({ success: false, message: details[0] ? `${details[0].field ? details[0].field + ': ' : ''}${details[0].message}` : 'Validation failed', errors: details });
  }
  if (err.isApiError) {
    const body = { success: false, message: err.message };
    if (err.details) body.errors = err.details;
    return res.status(err.status).json(body);
  }
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? `Image is too large (max ${Math.round(config.storage.maxBytes / 1024 / 1024)}MB)` : 'Upload failed';
    return res.status(400).json({ success: false, message: msg });
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ success: false, message: 'Malformed JSON body' });
  if (err.type === 'entity.too.large') return res.status(413).json({ success: false, message: 'Request body too large' });
  // PostgreSQL constraint errors
  if (err.code === '23505') return res.status(409).json({ success: false, message: 'That record already exists or the slot was just taken' });
  if (err.code === '23503') return res.status(409).json({ success: false, message: 'This record is linked to other data and cannot be changed this way' });
  if (err.code === '23514' || err.code === '22P02' || err.code === '23502') return res.status(400).json({ success: false, message: 'Some of the submitted values are not valid' });
  console.error('[error]', req.method, req.originalUrl, err && err.stack ? err.stack : err);
  res.status(500).json({ success: false, message: 'Something went wrong on our side. Please try again.' });
}

module.exports = { notFoundHandler, errorHandler };
