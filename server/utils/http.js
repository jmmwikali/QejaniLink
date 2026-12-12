'use strict';
class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
    this.isApiError = true;
  }
}
const badRequest = (m, d) => new ApiError(400, m, d);
const unauthorized = (m = 'Please sign in to continue') => new ApiError(401, m);
const forbidden = (m = 'You do not have permission to do that') => new ApiError(403, m);
const notFound = (m = 'Not found') => new ApiError(404, m);
const conflict = (m, d) => new ApiError(409, m, d);

const ok = (res, data = {}, message = 'Request completed successfully', status = 200) =>
  res.status(status).json({ success: true, message, data });
const created = (res, data = {}, message = 'Created successfully') => ok(res, data, message, 201);

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function parsePage(query, { defaultSize = 12, maxSize = 50 } = {}) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const pageSize = Math.min(maxSize, Math.max(1, parseInt(query.pageSize, 10) || defaultSize));
  return { page, pageSize, offset: (page - 1) * pageSize };
}
const pageMeta = (page, pageSize, total) => ({ page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) });

module.exports = { ApiError, badRequest, unauthorized, forbidden, notFound, conflict, ok, created, asyncHandler, parsePage, pageMeta };
