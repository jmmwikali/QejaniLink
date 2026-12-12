import React, { useState } from 'react';
import { Async, StatusBadge } from '../../components/common/ui';
import { BusinessForm } from './Onboarding';
import { useBusiness } from '../../contexts/BusinessContext';
import { useAsync } from '../../hooks/useAsync';
import { businessApi } from '../../services/endpoints';
import { useToast } from '../../contexts/ToastContext';
import { eatDate } from '../../utils/format';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function Hours({ business }) {
  const toast = useToast();
  const [hours, setHours] = useState(() => [0, 1, 2, 3, 4, 5, 6].map((d) => business.hours.find((h) => h.weekday === d) || { weekday: d, isClosed: true }));
  const [off, setOff] = useState(business.timeOff.map((t) => ({ date: t.date, reason: t.reason || '' }))); const [newOff, setNewOff] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const patch = (i, p) => setHours((hs) => hs.map((h, j) => (j === i ? { ...h, ...p } : h)));
  const save = async () => {
    setErr(''); setBusy(true);
    try { await businessApi.setHours(business.id, { hours: hours.map((h) => ({ weekday: h.weekday, isClosed: !!h.isClosed, opensAt: h.isClosed ? null : h.opensAt || '09:00', closesAt: h.isClosed ? null : h.closesAt || '17:00', breakStart: h.isClosed ? null : h.breakStart || null, breakEnd: h.isClosed ? null : h.breakEnd || null })), timeOff: off }); toast('Hours saved'); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="card pad"><h3>Opening hours & availability</h3>
      <p className="muted small">Times are East Africa Time. Appointment slots are generated from these hours, skipping breaks and days off, and can’t be double-booked.</p>
      {err && <div className="form-error" role="alert">{err}</div>}
      <div className="hours-grid">{hours.map((h, i) => (
        <div key={h.weekday} className="hours-row"><label className="check">{DAYS[h.weekday]}<input type="checkbox" aria-label={`${DAYS[h.weekday]} open`} checked={!h.isClosed} onChange={(e) => patch(i, { isClosed: !e.target.checked, opensAt: h.opensAt || '09:00', closesAt: h.closesAt || '17:00' })} /></label>
          {h.isClosed ? <span className="muted">Closed</span> : (
            <div className="times"><input className="input" type="time" aria-label="Opens" value={h.opensAt || ''} onChange={(e) => patch(i, { opensAt: e.target.value })} />–<input className="input" type="time" aria-label="Closes" value={h.closesAt || ''} onChange={(e) => patch(i, { closesAt: e.target.value })} />
              <span className="muted small">Break</span><input className="input" type="time" aria-label="Break starts" value={h.breakStart || ''} onChange={(e) => patch(i, { breakStart: e.target.value })} />–<input className="input" type="time" aria-label="Break ends" value={h.breakEnd || ''} onChange={(e) => patch(i, { breakEnd: e.target.value })} /></div>)}
        </div>))}</div>
      <h4 style={{ marginTop: 20 }}>Days off</h4>
      <div className="row">{off.map((o) => <span key={o.date} className="badge">{o.date}<button type="button" className="btn btn-ghost btn-sm" aria-label={`Remove ${o.date}`} onClick={() => setOff(off.filter((x) => x.date !== o.date))}>✕</button></span>)}</div>
      <div className="row" style={{ margin: '10px 0' }}><input className="input" style={{ maxWidth: 200 }} type="date" aria-label="Add a day off" min={eatDate(0)} value={newOff} onChange={(e) => setNewOff(e.target.value)} /><button type="button" className="btn btn-sm" disabled={!newOff || off.some((o) => o.date === newOff)} onClick={() => { setOff([...off, { date: newOff, reason: '' }]); setNewOff(''); }}>Add day off</button></div>
      <button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save hours'}</button>
    </div>
  );
}

export default function Settings() {
  const { business, reload } = useBusiness(); const toast = useToast();
  const state = useAsync(() => businessApi.manage(business.id), [business.id]);
  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      <div className="row between"><h1 style={{ fontSize: '2rem' }}>Business settings</h1><StatusBadge status={business.verificationStatus} /></div>
      <Async state={state}>{({ business: b }) => (<>
        <BusinessForm key={b.updatedAt || b.id} submitLabel="Save business details" initial={{ ...b, universityIds: b.universities.map((u) => u.id), subcategoryId: b.subcategoryId || '' }} onSubmit={async (body) => { await businessApi.update(b.id, body); toast('Business updated'); reload(); state.refetch(); }} />
        <Hours business={b} />
      </>)}</Async>
    </div>
  );
}
