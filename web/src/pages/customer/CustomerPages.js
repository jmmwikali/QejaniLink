import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Async, EmptyState, Pagination, StatusBadge, Tabs } from '../../components/common/ui';
import { BusinessCard, ListingCard } from '../../components/cards/Cards';
import { EmptyArt } from '../../components/illustrations/Illustrations';
import InteractionView from '../../components/interactions/InteractionView';
import ReportForm from '../../components/interactions/ReportForm';
import Field from '../../components/forms/Field';
import UploadField from '../../components/forms/UploadField';
import { useAsync } from '../../hooks/useAsync';
import { authApi, catalogApi, interactionApi, notificationApi, reportApi, savedApi } from '../../services/endpoints';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { TYPE_PLURAL, formatDateTime, formatMoney, timeAgo, validators } from '../../utils/format';

/* ---------- My Activity ---------- */
const EMPTY = {
  APPOINTMENT: ['📅', 'No appointments yet', 'Book a hairdresser, nail tech, photographer and more.', '/explore?type=SERVICE'],
  SERVICE_REQUEST: ['🧺', 'No service requests yet', 'Laundry, repairs and custom jobs show up here.', '/explore?type=SERVICE'],
  PRODUCT_ORDER: ['🛍️', 'No orders yet', 'Thrift, snacks and accessories you order show up here.', '/explore?type=PRODUCT'],
};
export function Activity() {
  const [type, setType] = useState('APPOINTMENT'); const [group, setGroup] = useState('active'); const [page, setPage] = useState(1);
  const state = useAsync(() => interactionApi.mine({ type, group, page }), [type, group, page]);
  return (
    <div className="container section">
      <h1 style={{ fontSize: '2.2rem' }}>My activity</h1>
      <Tabs label="Activity type" value={type} onChange={(v) => { setType(v); setPage(1); }} tabs={Object.keys(TYPE_PLURAL).map((k) => ({ value: k, label: TYPE_PLURAL[k] }))} />
      <div className="row" style={{ marginBottom: 16 }}>{[['active', 'In progress'], ['past', 'History']].map(([v, l]) => <button key={v} className={`chip ${group === v ? 'active' : ''}`} aria-pressed={group === v} onClick={() => { setGroup(v); setPage(1); }}>{l}</button>)}</div>
      <Async state={state} empty={(d) => !d.interactions.length && <EmptyState glyph={EMPTY[type][0]} title={group === 'active' ? EMPTY[type][1] : 'Nothing in your history yet'} action={group === 'active' ? <Link className="btn btn-primary" to={EMPTY[type][3]}>Explore</Link> : null}>{EMPTY[type][2]}</EmptyState>}>
        {(d) => (<>{d.interactions.map((i) => (
          <Link key={i.id} className="card activity-item" to={`/activity/${i.id}`}>
            <div className="grow"><strong>{i.listingTitle}</strong><div className="small muted">{i.businessName}{i.startsAt ? ` · ${formatDateTime(i.startsAt)}` : ''} · {timeAgo(i.updatedAt)}</div></div>
            {i.estimatedTotal !== null && <span className="price small">{formatMoney(i.estimatedTotal)}</span>}
            {i.status === 'COMPLETED' && !i.hasReview && <span className="badge accent">Leave a review</span>}<StatusBadge status={i.status} />
          </Link>))}<Pagination pagination={d.pagination} onPage={setPage} /></>)}
      </Async>
    </div>
  );
}
export function ActivityDetail() {
  const { id } = useParams(); const state = useAsync(() => interactionApi.get(id), [id]);
  return (
    <div className="container section">
      <Link to="/activity" className="small">← My activity</Link>
      <Async state={state}>{(d) => <InteractionView interaction={d.interaction} onChange={(interaction) => state.setData({ interaction })} />}</Async>
    </div>
  );
}

/* ---------- Saved ---------- */
export function Saved() {
  const state = useAsync(() => savedApi.list(), []);
  return (
    <div className="container section">
      <h1 style={{ fontSize: '2.2rem' }}>Saved</h1>
      <Async state={state} empty={(d) => !d.businesses.length && !d.listings.length && <EmptyState art={<EmptyArt variant="saved" />} title="Nothing saved yet" action={<Link className="btn btn-primary" to="/explore">Find something to save</Link>}>Tap Save on any business or listing to keep it here.</EmptyState>}>
        {(d) => (<>
          {d.businesses.length > 0 && <section><h2>Businesses</h2><div className="bgrid">{d.businesses.map((b) => <BusinessCard key={b.id} business={b} />)}</div></section>}
          {d.listings.length > 0 && <section className="section"><h2>Listings</h2><div className="lgrid">{d.listings.map((l) => <ListingCard key={l.id} listing={l} />)}</div></section>}
        </>)}
      </Async>
    </div>
  );
}

/* ---------- Profile ---------- */
export function Profile() {
  const { user, setUser, logout } = useAuth(); const toast = useToast(); const nav = useNavigate();
  const unis = useAsync(() => catalogApi.universities(), []);
  const [v, setV] = useState({ fullName: user.fullName, phone: user.phone || '', universityId: user.universityId || '', avatarUrl: user.avatarUrl });
  const [errs, setErrs] = useState({}); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' }); const [pwErr, setPwErr] = useState('');
  const save = async (e) => {
    e.preventDefault(); const er = { fullName: validators.required(v.fullName, 'Name'), phone: v.phone ? validators.phone(v.phone) : '' }; setErrs(er); setMsg('');
    if (Object.values(er).some(Boolean)) return;
    setBusy(true); try { const d = await authApi.updateProfile({ fullName: v.fullName, phone: v.phone || null, universityId: v.universityId || null, avatarUrl: v.avatarUrl || null }); setUser(d.user); toast('Profile saved'); } catch (ex) { setMsg(ex.message); } finally { setBusy(false); }
  };
  const changePw = async (e) => {
    e.preventDefault(); const er = validators.password(pw.newPassword); if (er) return setPwErr(er); setPwErr('');
    try { await authApi.changePassword(pw); setPw({ currentPassword: '', newPassword: '' }); toast('Password changed. Other devices were signed out.'); } catch (ex) { setPwErr(ex.message); }
  };
  return (
    <div className="container section" style={{ maxWidth: 760 }}>
      <h1 style={{ fontSize: '2.2rem' }}>Profile & settings</h1>
      <form className="card pad" onSubmit={save} noValidate>
        {msg && <div className="form-error" role="alert">{msg}</div>}
        <UploadField label="Profile photo" kind="avatar" value={v.avatarUrl} onChange={(url) => setV({ ...v, avatarUrl: url })} />
        <div className="form-grid">
          <Field label="Full name" value={v.fullName} error={errs.fullName} onChange={(e) => setV({ ...v, fullName: e.target.value })} />
          <Field label="Email" value={user.email} disabled hint="Contact support to change your email." readOnly />
          <Field label="Phone" type="tel" value={v.phone} error={errs.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} />
          <Field as="select" label="University" value={v.universityId} onChange={(e) => setV({ ...v, universityId: e.target.value })}><option value="">Not set</option>{unis.data?.universities.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Field>
        </div>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </form>
      <form className="card pad" style={{ marginTop: 16 }} onSubmit={changePw} noValidate>
        <h3>Change password</h3>{pwErr && <div className="form-error" role="alert">{pwErr}</div>}
        <div className="form-grid"><Field label="Current password" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /><Field label="New password" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></div>
        <button className="btn">Update password</button>
      </form>
      <div className="card pad" style={{ marginTop: 16 }}><h3>Sessions</h3><p className="muted">Signed in on a shared or lost device?</p>
        <div className="row"><button className="btn" onClick={async () => { await authApi.logoutAll(); await logout(); nav('/login'); }}>Sign out everywhere</button><button className="btn btn-ghost" onClick={async () => { await logout(); nav('/'); }}>Sign out</button></div></div>
    </div>
  );
}

/* ---------- Notifications ---------- */
export function Notifications() {
  const [page, setPage] = useState(1); const nav = useNavigate();
  const state = useAsync(() => notificationApi.list({ page, pageSize: 20 }), [page]);
  const open = async (n) => { if (!n.read_at) notificationApi.read(n.id).catch(() => {}); if (n.link) nav(n.link); };
  return (
    <div className="container section" style={{ maxWidth: 760 }}>
      <div className="row between"><h1 style={{ fontSize: '2.2rem' }}>Notifications</h1><button className="btn btn-sm" onClick={async () => { await notificationApi.readAll(); state.refetch(); }}>Mark all read</button></div>
      <Async state={state} empty={(d) => !d.notifications.length && <EmptyState glyph="🔔" title="You’re all caught up">Updates about your appointments, requests and orders appear here.</EmptyState>}>
        {(d) => (<>{d.notifications.map((n) => (
          <button key={n.id} onClick={() => open(n)} className="card activity-item" style={{ width: '100%', textAlign: 'left', cursor: 'pointer', borderLeft: n.read_at ? undefined : '6px solid var(--color-action)' }}>
            <div className="grow"><strong>{n.title}</strong><div className="small">{n.body}</div><div className="small muted">{timeAgo(n.created_at)}</div></div>{!n.read_at && <span className="badge accent">New</span>}
          </button>))}<Pagination pagination={d.pagination} onPage={setPage} /></>)}
      </Async>
    </div>
  );
}

/* ---------- Help & Support ---------- */
const FAQ = [
  ['How do I book an appointment?', 'Open a service that uses appointments, choose your options, pick a date and time, and send the request. The provider confirms, declines or suggests another time.'],
  ['Do I pay through QejaniLink?', 'No. QejaniLink doesn’t handle payments. You agree the final price and pay the provider directly.'],
  ['What happens after a provider accepts my service request?', 'They contact you on WhatsApp or by phone to agree the final price, collection and delivery. You can see everything under My activity.'],
  ['How do reviews work?', 'After a provider marks your appointment, request or order completed, you can leave one review for it.'],
  ['Something went wrong with a provider.', 'Open the item under My activity and use “Report a problem”, or use the form below. Our team reviews every report.'],
];
export function Help() {
  const { user } = useAuth(); const reports = useAsync(() => reportApi.mine(), [], { enabled: !!user }); const [sent, setSent] = useState(0);
  return (
    <div className="container section" style={{ maxWidth: 820 }}>
      <h1 style={{ fontSize: '2.2rem' }}>Help & support</h1>
      <div className="stack">{FAQ.map(([q, a]) => <details key={q} className="card pad"><summary style={{ fontWeight: 700, cursor: 'pointer' }}>{q}</summary><p style={{ margin: '10px 0 0' }}>{a}</p></details>)}</div>
      <h2 style={{ marginTop: 32 }}>Contact support</h2>
      {user ? <div className="card pad"><ReportForm key={sent} onDone={() => { setSent((n) => n + 1); reports.refetch(); }} /></div> : <p><Link to="/login">Sign in</Link> to contact support or report a problem.</p>}
      {user && reports.data?.reports.length > 0 && <><h3 style={{ marginTop: 24 }}>Your reports</h3>{reports.data.reports.map((r) => <div key={r.id} className="card pad" style={{ marginBottom: 10 }}><div className="row between"><strong>{r.reason}</strong><StatusBadge status={r.status} /></div><div className="small muted">{timeAgo(r.createdAt)}</div>{r.resolutionNote && <p style={{ margin: '8px 0 0' }}>Support: {r.resolutionNote}</p>}</div>)}</>}
    </div>
  );
}
