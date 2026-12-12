import { eatDate, formatMoney, formatTime, initials, STATUS, validators } from './format';

describe('format utils', () => {
  test('formats money in KES and handles null', () => { expect(formatMoney(1500)).toBe('KES 1,500'); expect(formatMoney(null)).toBe('—'); });
  test('shows times in East Africa Time (UTC+3)', () => { expect(formatTime('2030-06-10T06:00:00.000Z')).toMatch(/9:00/); });
  test('eatDate returns YYYY-MM-DD', () => { expect(eatDate(0)).toMatch(/^\d{4}-\d{2}-\d{2}$/); expect(eatDate(1) > eatDate(0)).toBe(true); });
  test('initials', () => { expect(initials('Mercy Achieng Otieno')).toBe('MA'); expect(initials('')).toBe('?'); });
  test('every interaction status has a label', () => {
    ['PENDING_RESPONSE', 'TIME_PROPOSED', 'ACCEPTED_ARRANGEMENTS_PENDING', 'CONFIRMED', 'ACCEPTED', 'READY_FOR_PICKUP', 'DISPATCHED', 'COMPLETED', 'DECLINED', 'CANCELLED'].forEach((s) => expect(STATUS[s].label).toBeTruthy());
  });
});
describe('validators', () => {
  test('email', () => { expect(validators.email('a@b.co')).toBe(''); expect(validators.email('nope')).not.toBe(''); });
  test('password policy', () => { expect(validators.password('short1')).not.toBe(''); expect(validators.password('longpassword')).toMatch(/number/); expect(validators.password('12345678')).toMatch(/letter/); expect(validators.password('Password123')).toBe(''); });
  test('Kenyan phone numbers', () => { ['0712345678', '+254712345678', '0112 345 678'].forEach((p) => expect(validators.phone(p)).toBe('')); ['123', '0812345678', ''].forEach((p) => expect(validators.phone(p)).not.toBe('')); });
});
