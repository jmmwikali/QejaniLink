'use strict';
// All timestamps are stored in UTC. East Africa Time (UTC+3, no DST) is used only for business hours / slot calculation.
const config = require('../config/env');
const OFFSET_MS = config.timezoneOffsetHours * 3600 * 1000;

/** 'YYYY-MM-DD' + minutes-from-midnight (EAT) -> UTC Date */
function eatToUtc(dateStr, minutes) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0) + minutes * 60000 - OFFSET_MS);
}
const weekdayOf = (dateStr) => { const [y, m, d] = dateStr.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
const timeToMinutes = (t) => { if (!t) return null; const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
const isValidDateStr = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(s + 'T00:00:00Z').getTime());
const todayEat = () => new Date(Date.now() + OFFSET_MS).toISOString().slice(0, 10);

module.exports = { eatToUtc, weekdayOf, timeToMinutes, isValidDateStr, todayEat };
