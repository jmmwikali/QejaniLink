'use strict';
/**
 * Email abstraction. No paid provider is wired in. In development/test the reset link is printed to the server console.
 * In production the link is NOT logged or returned: until an email provider is added to sendPasswordReset(),
 * password reset emails are not delivered. This is a documented limitation (docs/FEATURES.md).
 */
const config = require('../config/env');

async function sendPasswordReset({ to, name, link }) {
  if (config.isTest) module.exports.lastReset = { to, link };
  if (!config.isProd) {
    if (!config.isTest) console.log(`\n[mailer] Password reset for ${to} (${name}):\n  ${link}\n`);
    return { delivered: false, dev: true };
  }
  console.warn('[mailer] No email provider configured; password reset email was not sent.');
  return { delivered: false };
}
module.exports = { sendPasswordReset };
