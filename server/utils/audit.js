'use strict';
const db = require('../config/db');
/** Records an administrative action. `client` may be a transaction client or omitted. */
async function audit(req, action, targetType, targetId, details = {}, client = db) {
  await client.query(
    `INSERT INTO admin_audit_logs (admin_id, action, target_type, target_id, details, ip_address) VALUES ($1,$2,$3,$4,$5,$6)`,
    [req.user ? req.user.id : null, action, targetType || null, targetId ? String(targetId) : null, JSON.stringify(details), req.ip || null]);
}
module.exports = { audit };
