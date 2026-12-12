const TZ = 'Africa/Nairobi'; // stored in UTC, displayed in East Africa Time
export const formatMoney = (n) => (n === null || n === undefined ? '—' : `KES ${Number(n).toLocaleString('en-KE')}`);
export const formatDateTime = (iso) => (iso ? new Intl.DateTimeFormat('en-KE', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso)) : '');
export const formatDate = (iso) => (iso ? new Intl.DateTimeFormat('en-KE', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso)) : '');
export const formatTime = (iso) => (iso ? new Intl.DateTimeFormat('en-KE', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(iso)) : '');
export const timeAgo = (iso) => {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s / 60)}m ago`; if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`; return formatDate(iso);
};
/** 'YYYY-MM-DD' for today / n days ahead, in East Africa Time. */
export const eatDate = (offsetDays = 0) => new Date(Date.now() + 3 * 3600000 + offsetDays * 86400000).toISOString().slice(0, 10);
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join('') || '?';

export const STATUS = {
  PENDING_RESPONSE: { label: 'Awaiting reply', tone: 'warning' },
  TIME_PROPOSED: { label: 'New time proposed', tone: 'info' },
  ACCEPTED_ARRANGEMENTS_PENDING: { label: 'Accepted · arrange details', tone: 'info' },
  CONFIRMED: { label: 'Confirmed', tone: 'success' },
  ACCEPTED: { label: 'Accepted', tone: 'success' },
  READY_FOR_PICKUP: { label: 'Ready for pickup', tone: 'success' },
  DISPATCHED: { label: 'Dispatched', tone: 'info' },
  COMPLETED: { label: 'Completed', tone: 'accent' },
  DECLINED: { label: 'Declined', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: '' },
  UNVERIFIED: { label: 'Unverified', tone: '' }, PENDING: { label: 'Verification pending', tone: 'warning' },
  VERIFIED: { label: 'Verified', tone: 'success' }, REJECTED: { label: 'Rejected', tone: 'danger' }, SUSPENDED: { label: 'Suspended', tone: 'danger' },
  OPEN: { label: 'Open', tone: 'warning' }, INVESTIGATING: { label: 'Investigating', tone: 'info' }, RESOLVED: { label: 'Resolved', tone: 'success' }, DISMISSED: { label: 'Dismissed', tone: '' },
  ACTIVE: { label: 'Active', tone: 'success' }, VISIBLE: { label: 'Visible', tone: 'success' }, HIDDEN: { label: 'Hidden', tone: 'danger' }, REMOVED: { label: 'Removed', tone: 'danger' }, APPROVED: { label: 'Approved', tone: 'success' },
  PAUSED: { label: 'Paused', tone: 'warning' }, ENDED: { label: 'Ended', tone: '' },
};
export const TYPE_LABEL = { APPOINTMENT: 'Appointment', SERVICE_REQUEST: 'Service request', PRODUCT_ORDER: 'Order' };
export const TYPE_PLURAL = { APPOINTMENT: 'Appointments', SERVICE_REQUEST: 'Service requests', PRODUCT_ORDER: 'Orders' };
export const ACTION_LABEL = {
  ACCEPT: 'Accept', DECLINE: 'Decline', CANCEL: 'Cancel', COMPLETE: 'Mark completed', PROPOSE_TIME: 'Propose another time', ACCEPT_PROPOSAL: 'Accept new time',
  DECLINE_PROPOSAL: 'Decline new time', CONFIRM: 'Confirm arrangements', MARK_READY: 'Ready for pickup', DISPATCH: 'Mark dispatched',
};
export const EVENT_LABEL = {
  SUBMITTED: 'Request submitted', ACCEPTED: 'Accepted', DECLINED: 'Declined', CANCELLED: 'Cancelled', COMPLETED: 'Marked completed', TIME_PROPOSED: 'Proposed another time',
  PROPOSAL_ACCEPTED: 'Customer accepted the new time', PROPOSAL_DECLINED: 'Customer declined the new time', CONFIRMED: 'Arrangements confirmed', READY_FOR_PICKUP: 'Ready for pickup', DISPATCHED: 'Dispatched',
};

/** Client-side validators (the server validates everything again; these just give instant feedback). */
export const validators = {
  required: (v, label = 'This field') => (String(v ?? '').trim() ? '' : `${label} is required`),
  email: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim()) ? '' : 'Enter a valid email address'),
  password: (v) => (!v || v.length < 8 ? 'Use at least 8 characters' : !/[A-Za-z]/.test(v) ? 'Include at least one letter' : !/\d/.test(v) ? 'Include at least one number' : ''),
  phone: (v) => { const d = String(v || '').replace(/[\s\-()]/g, '').replace(/^\+/, ''); return /^(0[17]\d{8}|[17]\d{8}|254[17]\d{8})$/.test(d) ? '' : 'Enter a valid Kenyan number, e.g. 0712 345 678'; },
};
