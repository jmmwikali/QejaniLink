'use strict';
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProd = NODE_ENV === 'production';
const isTest = NODE_ENV === 'test';

const missing = [];
function required(name, { testDefault, devDefault } = {}) {
  const v = process.env[name];
  if (v && v.trim()) return v.trim();
  if (isTest && testDefault !== undefined) return testDefault;
  if (!isProd && devDefault !== undefined) return devDefault;
  missing.push(name);
  return '';
}
function optional(name, fallback = '') {
  const v = process.env[name];
  return v && v.trim() ? v.trim() : fallback;
}
function int(name, fallback) {
  const n = parseInt(process.env[name], 10);
  return Number.isFinite(n) ? n : fallback;
}

const dbDriver = optional('DB_DRIVER', 'pg'); // 'pg' (default) or 'pglite' (tests only)

const config = {
  nodeEnv: NODE_ENV,
  isProd,
  isTest,
  port: int('PORT', 4000),
  appBaseUrl: optional('APP_BASE_URL', 'http://localhost:3000'),
  frontendUrl: optional('FRONTEND_URL', optional('APP_BASE_URL', 'http://localhost:3000')),
  corsOrigins: optional('CORS_ORIGINS', 'http://localhost:3000').split(',').map((s) => s.trim()).filter(Boolean),
  dbDriver,
  databaseUrl: dbDriver === 'pglite' ? '' : required('DATABASE_URL'),
  databasePoolMax: int('DATABASE_POOL_MAX', 3),
  jwtSecret: required('JWT_SECRET', { testDefault: 'test-jwt-secret-test-jwt-secret-1234', devDefault: 'dev-only-jwt-secret-change-me-please-0000' }),
  sessionDays: int('SESSION_DAYS', 7),
  cookieDomain: optional('COOKIE_DOMAIN'),
  passwordResetMinutes: int('PASSWORD_RESET_MINUTES', 60),
  cronSecret: optional('CRON_SECRET'),
  rateLimitEnabled: !isTest || process.env.ENABLE_RATE_LIMIT === 'true',
  storage: {
    provider: optional('STORAGE_PROVIDER', isProd ? 'supabase' : 'local'), // local | supabase
    supabaseUrl: optional('SUPABASE_URL'),
    supabaseServiceKey: optional('SUPABASE_SERVICE_ROLE_KEY'),
    bucket: optional('STORAGE_BUCKET', 'qejanilink-media'),
    maxBytes: int('UPLOAD_MAX_BYTES', 2 * 1024 * 1024), // Vercel functions accept ~4.5MB bodies
  },
  timezoneOffsetHours: 3, // East Africa Time (UTC+3, no daylight saving)
};

if (isProd) {
  if (config.jwtSecret && config.jwtSecret.length < 32) missing.push('JWT_SECRET (must be at least 32 characters)');
  if (config.storage.provider === 'local') missing.push('STORAGE_PROVIDER (local storage cannot be used on Vercel; use supabase)');
}
if (config.storage.provider === 'supabase') {
  if (!config.storage.supabaseUrl) missing.push('SUPABASE_URL');
  if (!config.storage.supabaseServiceKey) missing.push('SUPABASE_SERVICE_ROLE_KEY');
}

if (missing.length) {
  const err = new Error(`Server configuration error. Missing or invalid environment variables: ${missing.join(', ')}. See .env.example.`);
  err.isConfigError = true;
  throw err;
}

module.exports = config;
