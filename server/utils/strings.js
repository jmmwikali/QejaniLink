'use strict';
const crypto = require('crypto');

function slugify(text) {
  return String(text).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'item';
}
const randomSuffix = (n = 4) => crypto.randomBytes(8).toString('hex').slice(0, n);
const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');
const escapeLike = (s) => String(s).replace(/[\\%_]/g, (m) => '\\' + m);

/** Normalises Kenyan numbers (07xx, 01xx, +2547xx, 2547xx) to digits "2547XXXXXXXX". Returns null if invalid. */
function normalizeKenyanPhone(input) {
  if (!input) return null;
  let d = String(input).replace(/[\s\-()]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  if (/^0[17]\d{8}$/.test(d)) d = '254' + d.slice(1);
  else if (/^[17]\d{8}$/.test(d)) d = '254' + d;
  return /^254[17]\d{8}$/.test(d) ? d : null;
}
const whatsappLink = (phone, text) => {
  const n = normalizeKenyanPhone(phone);
  return n ? `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}` : null;
};
const telLink = (phone) => { const n = normalizeKenyanPhone(phone); return n ? `tel:+${n}` : null; };

module.exports = { slugify, randomSuffix, sha256, escapeLike, normalizeKenyanPhone, whatsappLink, telLink };
