'use strict';
const { z, trimmed, email, password, optionalPhone, uuid, imageRef } = require('./common');
// NOTE: there is intentionally no `role` field. Self-registration always creates a CUSTOMER.
module.exports = {
  register: z.object({ fullName: trimmed(2, 100, 'Full name'), email, password, phone: optionalPhone, universityId: uuid.optional().nullable() }).strict(),
  login: z.object({ email, password: z.string().min(1, 'Password is required').max(100) }).strict(),
  forgot: z.object({ email }).strict(),
  reset: z.object({ token: z.string().min(20).max(200), password }).strict(),
  changePassword: z.object({ currentPassword: z.string().min(1).max(100), newPassword: password }).strict(),
  updateProfile: z.object({ fullName: trimmed(2, 100, 'Full name').optional(), phone: optionalPhone.optional(), universityId: uuid.nullable().optional(), avatarUrl: imageRef.nullable().optional() }).strict(),
};