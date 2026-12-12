'use strict';
const { ok, created, asyncHandler } = require('../utils/http');
const auth = require('../services/authService');
const { issueSession, clearSession } = require('../middleware/auth');

exports.csrf = (req, res) => ok(res, { csrfToken: req.csrfToken });
exports.register = asyncHandler(async (req, res) => {
  const user = await auth.register(req.valid.body);
  issueSession(res, user);
  created(res, { user: auth.publicUser(user) }, 'Account created');
});
exports.login = asyncHandler(async (req, res) => {
  const user = await auth.login(req.valid.body);
  issueSession(res, user);
  ok(res, { user: auth.publicUser(user) }, 'Signed in');
});
exports.logout = (req, res) => { clearSession(res); ok(res, {}, 'Signed out'); };
exports.logoutEverywhere = asyncHandler(async (req, res) => { await auth.logoutEverywhere(req.user.id); clearSession(res); ok(res, {}, 'Signed out of all devices'); });
exports.me = (req, res) => ok(res, { user: req.user ? auth.publicUser(req.user) : null });
exports.updateMe = asyncHandler(async (req, res) => ok(res, { user: auth.publicUser(await auth.updateProfile(req.user.id, req.valid.body)) }, 'Profile updated'));
exports.changePassword = asyncHandler(async (req, res) => {
  const r = await auth.changePassword(req.user.id, req.valid.body);
  issueSession(res, { id: r.id, token_version: r.token_version }); // keep this device signed in, revoke the others
  ok(res, {}, 'Password changed. Other devices were signed out.');
});
exports.forgot = asyncHandler(async (req, res) => { await auth.requestPasswordReset(req.valid.body.email); ok(res, {}, 'If that email has an account, a reset link is on its way.'); });
exports.reset = asyncHandler(async (req, res) => { await auth.resetPassword(req.valid.body); ok(res, {}, 'Password updated. You can sign in now.'); });
