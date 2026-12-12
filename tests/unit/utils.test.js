process.env.NODE_ENV = 'test'; process.env.DB_DRIVER = 'pglite';
const { normalizeKenyanPhone, whatsappLink, slugify, escapeLike } = require('../../server/utils/strings');
const { eatToUtc, weekdayOf, timeToMinutes } = require('../../server/utils/time');
const { TRANSITIONS } = require('../../server/services/interactionService');
const { validateImage } = require('../../server/services/storage');

test('normalises Kenyan phone numbers', () => {
  for (const v of ['0712345678', '+254712345678', '254712345678', '0712 345 678', '712345678', '0112345678']) expect(normalizeKenyanPhone(v)).toMatch(/^254[17]\d{8}$/);
  for (const v of ['', null, '12345', '0812345678', 'abc', '+1 555 123 4567']) expect(normalizeKenyanPhone(v)).toBeNull();
  expect(whatsappLink('0712345678', 'Hi there')).toBe('https://wa.me/254712345678?text=Hi%20there');
});
test('slugify and LIKE escaping', () => {
  expect(slugify("Mercy's Nails & Beauty!")).toBe('mercys-nails-beauty');
  expect(escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\');
});
test('East Africa Time conversion is UTC+3 with no DST', () => {
  expect(eatToUtc('2030-06-10', 9 * 60).toISOString()).toBe('2030-06-10T06:00:00.000Z');
  expect(eatToUtc('2030-06-10', 60).toISOString()).toBe('2030-06-09T22:00:00.000Z');
  expect(weekdayOf('2030-06-10')).toBe(1); expect(timeToMinutes('13:30:00')).toBe(810);
});
test('every state-machine transition leads to a valid status and terminal states have no exits', () => {
  const valid = new Set(['PENDING_RESPONSE','TIME_PROPOSED','ACCEPTED_ARRANGEMENTS_PENDING','CONFIRMED','ACCEPTED','READY_FOR_PICKUP','DISPATCHED','COMPLETED','DECLINED','CANCELLED']);
  for (const [type, states] of Object.entries(TRANSITIONS)) for (const [from, actions] of Object.entries(states)) {
    expect(valid.has(from)).toBe(true);
    expect(['COMPLETED', 'DECLINED', 'CANCELLED']).not.toContain(from);
    for (const rule of Object.values(actions)) { expect(valid.has(rule.to)).toBe(true); expect(['CUSTOMER', 'PROVIDER', 'BOTH']).toContain(rule.side); }
  }
  expect(Object.keys(TRANSITIONS)).toEqual(['APPOINTMENT', 'SERVICE_REQUEST', 'PRODUCT_ORDER']);
});
test('image validation checks real file contents, size and dimensions', () => {
  const png = (w, h) => { const b = Buffer.alloc(33); Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').copy(b); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
  expect(validateImage(png(400, 300)).mime).toBe('image/png');
  expect(() => validateImage(png(50, 50))).toThrow(/at least/);
  expect(() => validateImage(png(9000, 100))).toThrow(/at most/);
  expect(() => validateImage(Buffer.from('<?php echo 1; ?>'))).toThrow();
  expect(() => validateImage(Buffer.from('GIF89a' + 'x'.repeat(30)))).toThrow();
  expect(() => validateImage(Buffer.alloc(0))).toThrow();
});
