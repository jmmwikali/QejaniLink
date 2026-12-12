import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Async, ConfirmDialog, Modal, StatusBadge, Tabs } from '../../components/common/ui';
import DataTable from '../../components/dashboard/DataTable';
import Field from '../../components/forms/Field';
import { useAsync } from '../../hooks/useAsync';
import { useDebounce } from '../../hooks/useDebounce';
import { adminApi } from '../../services/endpoints';
import { useToast } from '../../contexts/ToastContext';
import { TYPE_LABEL, formatDate, formatDateTime, formatMoney, timeAgo } from '../../utils/format';

const Title = ({ children, action }) => <div className="row between" style={{ marginBottom: 16 }}><h1 style={{ fontSize: '2rem', margin: 0 }}>{children}</h1>{action}</div>;
/** Runs an admin action and reloads, surfacing errors as toasts. */
function useAct(reload) { const toast = useToast(); return async (fn, ok = 'Done') => { try { await fn(); toast(ok); reload(); } catch (e) { toast(e.message, 'error'); } }; }

export function AdminOverview() {
  const state = useAsync(() => adminApi.stats(), []);
  return (
    <div><Title>Platform overview</Title>
      <Async state={state}>{(s) => (<>
        <div className="stat-grid">
          {[['Registered users', s.users], ['Businesses', s.businesses], ['Verified businesses', s.verifiedBusinesses], ['Active listings', s.activeListings], ['Pending verification', s.pendingVerifications, s.pendingVerifications > 0], ['Customer interactions', s.interactions], ['Open reports', s.openReports, s.openReports > 0], ['Stale interactions', s.staleInteractions, s.staleInteractions > 0]]
            .map(([l, n, hot]) => <div key={l} className={`stat ${hot ? 'hot' : ''}`}><div className="n">{n}</div><div className="l">{l}</div></div>)}
        </div>
        <div className="grid two">
          <div className="card pad"><h3>Interactions by type</h3>{s.interactionsByType.length ? s.interactionsByType.map((t) => <div key={t.type} className="row between"><span>{TYPE_LABEL[t.type]}</span><strong>{t.n}</strong></div>) : <p className="muted">None yet.</p>}</div>
          <div className="card pad"><h3>Recent admin activity</h3>{s.recentActivity.length ? s.recentActivity.map((a, i) => <div key={i} className="row between small"><span>{a.action.replace(/_/g, ' ').toLowerCase()}</span><span className="muted">{timeAgo(a.createdAt)}</span></div>) : <p className="muted">No admin actions yet.</p>}</div>
        </div>
        <p style={{ marginTop: 16 }}><Link to="/admin/businesses?status=PENDING" className="btn">Review pending verifications</Link></p>
      </>)}</Async>
    </div>
  );
}

export function AdminUsers() {
  const [q, setQ] = useState(''); const dq = useDebounce(q); const [role, setRole] = useState(''); const [page, setPage] = useState(1); const [dlg, setDlg] = useState(null); const [view, setView] = useState(null);
  const state = useAsync(() => adminApi.users({ q: dq, role, page }), [dq, role, page]); const act = useAct(state.refetch);
  return (
    <div><Title>Users</Title>
      <div className="row" style={{ marginBottom: 12 }}><input className="input" style={{ maxWidth: 280 }} type="search" placeholder="Search name or email" aria-label="Search users" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <select className="select" style={{ maxWidth: 200 }} aria-label="Role" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}><option value="">All roles</option><option value="CUSTOMER">Customers</option><option value="BUSINESS_OWNER">Business owners</option><option value="ADMIN">Admins</option></select></div>
      <DataTable state={state} onPage={setPage} columns={[
        { key: 'fullName', label: 'Name', render: (u) => <button className="btn btn-ghost btn-sm" onClick={() => setView(u.id)}>{u.fullName}</button> }, { key: 'email', label: 'Email' },
        { key: 'role', label: 'Role', render: (u) => <span className="badge">{u.role.replace('_', ' ')}</span> }, { key: 'status', label: 'Status', render: (u) => <StatusBadge status={u.status} /> },
        { key: 'createdAt', label: 'Joined', render: (u) => formatDate(u.createdAt) },
        { key: 'a', label: '', render: (u) => u.status === 'ACTIVE' ? <button className="btn btn-sm btn-danger" onClick={() => setDlg({ u, status: 'SUSPENDED' })}>Suspend</button> : <button className="btn btn-sm" onClick={() => setDlg({ u, status: 'ACTIVE' })}>Reactivate</button> }]} />
      {dlg && <ConfirmDialog danger={dlg.status === 'SUSPENDED'} title={`${dlg.status === 'SUSPENDED' ? 'Suspend' : 'Reactivate'} ${dlg.u.fullName}?`} message={dlg.status === 'SUSPENDED' ? 'They’ll be signed out immediately and can’t sign in until reactivated.' : undefined} withNote noteLabel="Reason" confirmLabel={dlg.status === 'SUSPENDED' ? 'Suspend' : 'Reactivate'} onClose={() => setDlg(null)} onConfirm={(reason) => act(() => adminApi.setUserStatus(dlg.u.id, { status: dlg.status, reason }), 'Account updated')} />}
      {view && <UserDetail id={view} onClose={() => setView(null)} />}
    </div>
  );
}
function UserDetail({ id, onClose }) {
  const s = useAsync(() => adminApi.user(id), [id]);
  return (
    <Modal title="User details" onClose={onClose}><Async state={s}>{({ user: u }) => (<div className="stack">
      <div><strong>{u.fullName}</strong><div className="muted small">{u.email} · {u.phone || 'no phone'} · last seen {u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'never'}</div></div>
      <div><h4>Businesses</h4>{u.businesses.length ? u.businesses.map((b) => <div key={b.id} className="row between"><span>{b.name}</span><StatusBadge status={b.verification_status} /></div>) : <span className="muted small">None</span>}</div>
      <div><h4>Recent interactions</h4>{u.recentInteractions.length ? u.recentInteractions.map((i) => <div key={i.id} className="row between small"><span>{i.listing_title}</span><StatusBadge status={i.status} /></div>) : <span className="muted small">None</span>}</div>
      <div><h4>Reports</h4>{u.reports.length ? u.reports.map((r) => <div key={r.id} className="row between small"><span>{r.reason}</span><StatusBadge status={r.status} /></div>) : <span className="muted small">None</span>}</div></div>)}</Async></Modal>
  );
}

export function AdminBusinesses() {
  const initial = new URLSearchParams(window.location.search).get('status') || '';
  const [status, setStatus] = useState(initial); const [q, setQ] = useState(''); const dq = useDebounce(q); const [page, setPage] = useState(1); const [dlg, setDlg] = useState(null);
  const state = useAsync(() => adminApi.businesses({ status, q: dq, page }), [status, dq, page]); const act = useAct(state.refetch);
  const LABEL = { VERIFY: 'Verify', REJECT: 'Reject', SUSPEND: 'Suspend', REACTIVATE: 'Reactivate' };
  return (
    <div><Title>Businesses</Title>
      <Tabs label="Verification status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} tabs={[['', 'All'], ['PENDING', 'Pending'], ['VERIFIED', 'Verified'], ['UNVERIFIED', 'Unverified'], ['REJECTED', 'Rejected'], ['SUSPENDED', 'Suspended']].map(([value, label]) => ({ value, label }))} />
      <input className="input" style={{ maxWidth: 280, marginBottom: 12 }} type="search" placeholder="Search by name" aria-label="Search businesses" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      <DataTable state={state} onPage={setPage} columns={[
        { key: 'name', label: 'Business', render: (b) => <><Link to={`/b/${b.slug}`}><strong>{b.name}</strong></Link><div className="small muted">{b.categoryName} · {b.listings} listings · by {b.ownerName}</div></> },
        { key: 's', label: 'Status', render: (b) => <><StatusBadge status={b.verificationStatus} />{b.verificationNote && <div className="small muted">{b.verificationNote}</div>}</> },
        { key: 'f', label: 'Featured', render: (b) => <input type="checkbox" aria-label={`Feature ${b.name}`} checked={b.isFeatured} onChange={(e) => act(() => adminApi.feature(b.id, e.target.checked), 'Updated')} /> },
        { key: 'a', label: 'Actions', render: (b) => <div className="row" style={{ gap: 6 }}>{(b.verificationStatus === 'SUSPENDED' ? ['REACTIVATE'] : [b.verificationStatus !== 'VERIFIED' && 'VERIFY', b.verificationStatus !== 'REJECTED' && 'REJECT', 'SUSPEND'].filter(Boolean)).map((d) => <button key={d} className={`btn btn-sm ${d === 'SUSPEND' || d === 'REJECT' ? 'btn-danger' : ''}`} onClick={() => setDlg({ b, d })}>{LABEL[d]}</button>)}</div> }]} />
      {dlg && <ConfirmDialog danger={['SUSPEND', 'REJECT'].includes(dlg.d)} title={`${LABEL[dlg.d]} ${dlg.b.name}?`} withNote noteLabel={dlg.d === 'VERIFY' || dlg.d === 'REACTIVATE' ? 'Note to owner' : 'Reason (shown to the owner)'} noteRequired={['SUSPEND', 'REJECT'].includes(dlg.d)} confirmLabel={LABEL[dlg.d]} onClose={() => setDlg(null)} onConfirm={(note) => act(() => adminApi.decide(dlg.b.id, { decision: dlg.d, note }), 'Business updated')} />}
    </div>
  );
}

export function AdminListings() {
  const [q, setQ] = useState(''); const dq = useDebounce(q); const [mod, setMod] = useState(''); const [page, setPage] = useState(1); const [dlg, setDlg] = useState(null);
  const state = useAsync(() => adminApi.listings({ q: dq, moderation: mod, page }), [dq, mod, page]); const act = useAct(state.refetch);
  return (
    <div><Title>Listings</Title>
      <div className="row" style={{ marginBottom: 12 }}><input className="input" style={{ maxWidth: 280 }} type="search" placeholder="Search listing or business" aria-label="Search listings" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /><select className="select" style={{ maxWidth: 200 }} aria-label="Moderation" value={mod} onChange={(e) => { setMod(e.target.value); setPage(1); }}><option value="">All</option><option value="APPROVED">Approved</option><option value="REMOVED">Removed</option></select></div>
      <DataTable state={state} onPage={setPage} columns={[
        { key: 'title', label: 'Listing', render: (l) => <><Link to={`/listings/${l.id}`}><strong>{l.title}</strong></Link><div className="small muted">{l.businessName} · {TYPE_LABEL[l.interactionMethod]}</div></> },
        { key: 'm', label: 'Status', render: (l) => <><StatusBadge status={l.moderationStatus} />{!l.isActive && l.moderationStatus === 'APPROVED' && <span className="badge" style={{ marginLeft: 4 }}>Inactive</span>}{l.moderationNote && <div className="small muted">{l.moderationNote}</div>}</> },
        { key: 'c', label: 'Created', render: (l) => formatDate(l.createdAt) },
        { key: 'a', label: '', render: (l) => l.moderationStatus === 'APPROVED' ? <button className="btn btn-sm btn-danger" onClick={() => setDlg({ l, d: 'REMOVE' })}>Remove</button> : <button className="btn btn-sm" onClick={() => setDlg({ l, d: 'RESTORE' })}>Restore</button> }]} />
      {dlg && <ConfirmDialog danger={dlg.d === 'REMOVE'} title={`${dlg.d === 'REMOVE' ? 'Remove' : 'Restore'} “${dlg.l.title}”?`} withNote noteLabel="Reason (shown to the owner)" noteRequired={dlg.d === 'REMOVE'} confirmLabel={dlg.d === 'REMOVE' ? 'Remove' : 'Restore'} onClose={() => setDlg(null)} onConfirm={(note) => act(() => adminApi.moderateListing(dlg.l.id, { decision: dlg.d, note }), 'Listing updated')} />}
    </div>
  );
}

export function AdminCategories() {
  const state = useAsync(() => adminApi.categories(), []); const act = useAct(state.refetch);
  const [name, setName] = useState(''); const [kind, setKind] = useState('BOTH'); const [subs, setSubs] = useState({}); const [del, setDel] = useState(null);
  const move = (list, i, dir) => { const ids = list.map((c) => c.id); const j = i + dir; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; act(() => adminApi.reorderCategories(ids), 'Order saved'); };
  return (
    <div><Title>Categories</Title>
      <form className="card pad row" onSubmit={(e) => { e.preventDefault(); act(async () => { await adminApi.createCategory({ name, kind }); setName(''); }, 'Category created'); }}>
        <input className="input" style={{ maxWidth: 260 }} placeholder="New category name" aria-label="New category name" value={name} onChange={(e) => setName(e.target.value)} />
        <select className="select" style={{ maxWidth: 190 }} aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value)}><option value="BOTH">Services & products</option><option value="SERVICE">Services only</option><option value="PRODUCT">Products only</option></select>
        <button className="btn btn-primary" disabled={name.trim().length < 2}>Add category</button></form>
      <Async state={state}>{({ categories }) => (<div className="stack" style={{ marginTop: 16 }}>{categories.map((c, i) => (
        <div key={c.id} className="card pad" style={{ opacity: c.is_active ? 1 : .6 }}>
          <div className="row between"><div className="row"><strong style={{ fontSize: '1.1rem' }}>{c.name}</strong><span className="badge">{c.kind}</span>{!c.is_active && <span className="badge danger">Inactive</span>}</div>
            <div className="row" style={{ gap: 6 }}>
              <button className="btn btn-sm" aria-label={`Move ${c.name} up`} disabled={i === 0} onClick={() => move(categories, i, -1)}>↑</button><button className="btn btn-sm" aria-label={`Move ${c.name} down`} disabled={i === categories.length - 1} onClick={() => move(categories, i, 1)}>↓</button>
              <label className="check small"><input type="checkbox" checked={c.is_featured} onChange={(e) => act(() => adminApi.updateCategory(c.id, { isFeatured: e.target.checked }), 'Updated')} />On homepage</label>
              <button className="btn btn-sm" onClick={() => act(() => adminApi.updateCategory(c.id, { isActive: !c.is_active }), 'Updated')}>{c.is_active ? 'Deactivate' : 'Activate'}</button>
              <button className="btn btn-sm btn-danger" onClick={() => setDel(c)}>Delete</button></div></div>
          <div className="row" style={{ marginTop: 10 }}>{c.subcategories.map((s) => <span key={s.id} className="badge" style={{ opacity: s.is_active ? 1 : .5 }}>{s.name}<button className="btn btn-ghost btn-sm" aria-label={`${s.is_active ? 'Deactivate' : 'Activate'} ${s.name}`} onClick={() => act(() => adminApi.updateSub(s.id, { isActive: !s.is_active }), 'Updated')}>{s.is_active ? '⏸' : '▶'}</button><button className="btn btn-ghost btn-sm" aria-label={`Delete ${s.name}`} onClick={() => act(() => adminApi.deleteSub(s.id), 'Deleted')}>✕</button></span>)}
            <form className="row" style={{ gap: 6 }} onSubmit={(e) => { e.preventDefault(); act(async () => { await adminApi.createSub(c.id, { name: subs[c.id] }); setSubs({ ...subs, [c.id]: '' }); }, 'Subcategory added'); }}>
              <input className="input" style={{ minHeight: 34, width: 170 }} placeholder="＋ subcategory" aria-label={`New subcategory for ${c.name}`} value={subs[c.id] || ''} onChange={(e) => setSubs({ ...subs, [c.id]: e.target.value })} /></form></div>
        </div>))}</div>)}</Async>
      {del && <ConfirmDialog danger title={`Delete ${del.name}?`} message="Only categories that nothing uses can be deleted. If it’s in use, deactivate it instead." confirmLabel="Delete" onClose={() => setDel(null)} onConfirm={async () => { await adminApi.deleteCategory(del.id); state.refetch(); }} />}
    </div>
  );
}

export function AdminUniversities() {
  const state = useAsync(() => adminApi.universities(), []); const act = useAct(state.refetch); const [f, setF] = useState({ name: '', shortName: '', city: '' });
  return (
    <div><Title>Universities</Title>
      <form className="card pad row" onSubmit={(e) => { e.preventDefault(); act(async () => { await adminApi.createUniversity(f); setF({ name: '', shortName: '', city: '' }); }, 'University added'); }}>
        <input className="input" style={{ maxWidth: 260 }} placeholder="University name" aria-label="University name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /><input className="input" style={{ maxWidth: 110 }} placeholder="Short" aria-label="Short name" value={f.shortName} onChange={(e) => setF({ ...f, shortName: e.target.value })} /><input className="input" style={{ maxWidth: 160 }} placeholder="City" aria-label="City" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} />
        <button className="btn btn-primary" disabled={f.name.trim().length < 2}>Add</button></form>
      <div style={{ marginTop: 16 }}><Async state={state}>{({ universities }) => <div className="table-wrap"><table className="table"><thead><tr><th>Name</th><th>Short</th><th>City</th><th>Status</th><th /></tr></thead><tbody>{universities.map((u) => <tr key={u.id}><td><strong>{u.name}</strong></td><td>{u.short_name}</td><td>{u.city}</td><td><StatusBadge status={u.is_active ? 'ACTIVE' : 'SUSPENDED'} /></td><td><button className="btn btn-sm" onClick={() => act(() => adminApi.updateUniversity(u.id, { isActive: !u.is_active }), 'Updated')}>{u.is_active ? 'Deactivate' : 'Activate'}</button></td></tr>)}</tbody></table></div>}</Async></div>
    </div>
  );
}

export function AdminReports() {
  const [tab, setTab] = useState('OPEN'); const [page, setPage] = useState(1); const [dlg, setDlg] = useState(null);
  const reports = useAsync(() => adminApi.reports({ status: tab === 'REVIEWS' || tab === 'STALE' ? 'OPEN' : tab, page }), [tab, page], { enabled: !['REVIEWS', 'STALE'].includes(tab) });
  const reviews = useAsync(() => adminApi.reviews({ page }), [page, tab], { enabled: tab === 'REVIEWS' });
  const stale = useAsync(() => adminApi.stale({ page }), [page, tab], { enabled: tab === 'STALE' });
  const act = useAct(() => { reports.refetch(); reviews.refetch(); });
  return (
    <div><Title>Reports, reviews & complaints</Title>
      <Tabs label="Reports" value={tab} onChange={(v) => { setTab(v); setPage(1); }} tabs={[['OPEN', 'Open'], ['INVESTIGATING', 'Investigating'], ['RESOLVED', 'Resolved'], ['DISMISSED', 'Dismissed'], ['REVIEWS', 'Reviews'], ['STALE', 'Stale orders & requests']].map(([value, label]) => ({ value, label }))} />
      {tab === 'REVIEWS' ? <DataTable state={reviews} onPage={setPage} columns={[
        { key: 'r', label: 'Review', render: (r) => <><span className="stars">{'★'.repeat(r.rating)}</span> <strong>{r.businessName}</strong><div>{r.body || <span className="muted">No text</span>}</div><div className="small muted">by {r.author} · {formatDate(r.createdAt)}{r.openReports > 0 && <span className="badge danger" style={{ marginLeft: 6 }}>{r.openReports} report(s)</span>}</div></> },
        { key: 's', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
        { key: 'a', label: '', render: (r) => r.status === 'VISIBLE' ? <button className="btn btn-sm btn-danger" onClick={() => setDlg({ kind: 'review', r, status: 'HIDDEN' })}>Hide</button> : <button className="btn btn-sm" onClick={() => act(() => adminApi.moderateReview(r.id, { status: 'VISIBLE' }), 'Review restored')}>Restore</button> }]} />
      : tab === 'STALE' ? <DataTable state={stale} onPage={setPage} empty="No stale items 🎉" columns={[
        { key: 'l', label: 'Item', render: (i) => <><strong>{i.listingTitle}</strong><div className="small muted">{i.businessName} · {TYPE_LABEL[i.type]}</div></> }, { key: 's', label: 'Status', render: (i) => <StatusBadge status={i.status} /> }, { key: 'u', label: 'Last update', render: (i) => timeAgo(i.updatedAt) }]} />
      : <DataTable state={reports} onPage={setPage} empty="No reports in this state" columns={[
        { key: 'r', label: 'Report', render: (r) => <><strong>{r.reason}</strong> <span className="badge">{r.targetType}</span><div className="small">{r.details}</div><div className="small muted">by {r.reporterName} · {timeAgo(r.createdAt)}{r.resolutionNote && ` · Outcome: ${r.resolutionNote}`}</div></> },
        { key: 's', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
        { key: 'a', label: '', render: (r) => ['OPEN', 'INVESTIGATING'].includes(r.status) && <div className="row" style={{ gap: 6 }}>{r.status === 'OPEN' && <button className="btn btn-sm" onClick={() => setDlg({ kind: 'report', r, status: 'INVESTIGATING' })}>Investigate</button>}<button className="btn btn-sm btn-primary" onClick={() => setDlg({ kind: 'report', r, status: 'RESOLVED' })}>Resolve</button><button className="btn btn-sm" onClick={() => setDlg({ kind: 'report', r, status: 'DISMISSED' })}>Dismiss</button></div> }]} />}
      {dlg && <ConfirmDialog danger={dlg.status === 'HIDDEN'} title={dlg.kind === 'review' ? 'Hide this review?' : `${dlg.status[0] + dlg.status.slice(1).toLowerCase()} report`} withNote noteLabel={dlg.kind === 'review' ? 'Reason' : 'Note (sent to the reporter)'} noteRequired={dlg.kind === 'review' || ['RESOLVED', 'DISMISSED'].includes(dlg.status)} confirmLabel="Confirm" onClose={() => setDlg(null)}
        onConfirm={(note) => act(() => (dlg.kind === 'review' ? adminApi.moderateReview(dlg.r.id, { status: dlg.status, note }) : adminApi.resolveReport(dlg.r.id, { status: dlg.status, note })), 'Updated')} />}
    </div>
  );
}

export function AdminPromotions() {
  const settings = useAsync(() => adminApi.promoSettings(), []); const promos = useAsync(() => adminApi.promotions(), []);
  const biz = useAsync(() => adminApi.businesses({ pageSize: 50 }), []);
  const act = useAct(() => { settings.refetch(); promos.refetch(); });
  const [f, setF] = useState({ businessId: '', placement: 'HOME_FEATURED_BUSINESS', days: 7, listingId: '' });
  const create = (e) => { e.preventDefault(); const start = new Date(); const end = new Date(start.getTime() + f.days * 86400000); act(() => adminApi.createPromotion({ businessId: f.businessId, placement: f.placement, listingId: f.listingId || null, startsAt: start.toISOString(), endsAt: end.toISOString() }), 'Promotion created'); };
  return (
    <div><Title>Promotions</Title>
      <p className="muted">Promotions are labelled “promoted” everywhere and rotate fairly between advertisers. They are switched off until you enable a placement. No payments are processed; prices are recorded for bookkeeping.</p>
      <Async state={settings}>{({ settings: list }) => (<div className="grid two">{list.map((s) => <PlacementCard key={s.placement} s={s} onSave={(b) => act(() => adminApi.updatePromoSettings(s.placement, b), 'Settings saved')} />)}</div>)}</Async>
      <h2 style={{ marginTop: 28 }}>Create a promotion</h2>
      <form className="card pad form-grid" onSubmit={create}>
        <Field as="select" label="Placement" value={f.placement} onChange={(e) => setF({ ...f, placement: e.target.value })}>{['HOME_FEATURED_BUSINESS', 'HOME_PROMOTED_LISTING', 'CATEGORY_TOP', 'SEARCH_BOOST'].map((p) => <option key={p} value={p}>{p.replace(/_/g, ' ').toLowerCase()}</option>)}</Field>
        <Field as="select" label="Business" value={f.businessId} onChange={(e) => setF({ ...f, businessId: e.target.value })}><option value="">Choose…</option>{biz.data?.items.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Field>
        <Field label="Listing ID (for listing placements)" value={f.listingId} onChange={(e) => setF({ ...f, listingId: e.target.value })} hint="Copy from the listing URL." />
        <Field label="Days" type="number" min="1" value={f.days} onChange={(e) => setF({ ...f, days: Number(e.target.value) })} />
        <div><button className="btn btn-primary" disabled={!f.businessId}>Create</button></div>
      </form>
      <h2 style={{ marginTop: 28 }}>All promotions</h2>
      <DataTable state={{ ...promos, data: promos.data && { items: promos.data.promotions } }} empty="No promotions yet" columns={[
        { key: 'b', label: 'Business', render: (p) => <><strong>{p.businessName}</strong><div className="small muted">{p.listingTitle || 'Business placement'}</div></> }, { key: 'placement', label: 'Placement', render: (p) => p.placement.replace(/_/g, ' ').toLowerCase() },
        { key: 'd', label: 'Runs', render: (p) => `${formatDate(p.startsAt)} → ${formatDate(p.endsAt)}` }, { key: 'k', label: 'Clicks', render: (p) => p.clicks }, { key: 'price', label: 'Price', render: (p) => formatMoney(p.priceKes) }, { key: 's', label: 'Status', render: (p) => <StatusBadge status={p.status} /> },
        { key: 'a', label: '', render: (p) => p.status === 'ACTIVE' ? <button className="btn btn-sm" onClick={() => act(() => adminApi.setPromotionStatus(p.id, 'PAUSED'), 'Paused')}>Pause</button> : p.status === 'PAUSED' ? <button className="btn btn-sm" onClick={() => act(() => adminApi.setPromotionStatus(p.id, 'ACTIVE'), 'Resumed')}>Resume</button> : null }]} />
    </div>
  );
}
function PlacementCard({ s, onSave }) {
  const [v, setV] = useState(s);
  return (
    <div className="card pad"><div className="row between"><strong>{s.placement.replace(/_/g, ' ').toLowerCase()}</strong><label className="check small"><input type="checkbox" checked={v.isEnabled} onChange={(e) => setV({ ...v, isEnabled: e.target.checked })} />Enabled</label></div>
      <div className="form-grid" style={{ marginTop: 12 }}><Field label="Label shown" value={v.label} onChange={(e) => setV({ ...v, label: e.target.value })} /><Field label="Price per day (KES)" type="number" min="0" value={v.pricePerDay} onChange={(e) => setV({ ...v, pricePerDay: Number(e.target.value) })} /><Field label="Max active at once" type="number" min="0" value={v.maxActive} onChange={(e) => setV({ ...v, maxActive: Number(e.target.value) })} /><Field label="Min–max days" value={`${v.minDays}–${v.maxDays}`} readOnly hint="Edit via API for now" /></div>
      <button className="btn btn-sm btn-primary" onClick={() => onSave({ label: v.label, isEnabled: v.isEnabled, pricePerDay: v.pricePerDay, maxActive: v.maxActive })}>Save</button></div>
  );
}

export function AdminHomepage() {
  const state = useAsync(() => adminApi.announcements(), []); const act = useAct(state.refetch); const [f, setF] = useState({ title: '', body: '', link: '' });
  return (
    <div><Title>Homepage</Title>
      <p className="muted">Featured businesses are set from <Link to="/admin/businesses">Businesses</Link>, and featured categories from <Link to="/admin/categories">Categories</Link> (“On homepage”). Announcements appear in the banner at the top.</p>
      <form className="card pad" onSubmit={(e) => { e.preventDefault(); act(async () => { await adminApi.createAnnouncement({ ...f, link: f.link || null, isActive: true }); setF({ title: '', body: '', link: '' }); }, 'Announcement published'); }}>
        <div className="form-grid"><Field label="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /><Field label="Text" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /><Field label="Link (optional)" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} placeholder="/explore?type=SERVICE" /></div>
        <button className="btn btn-primary" disabled={f.title.trim().length < 2}>Publish announcement</button></form>
      <div style={{ marginTop: 16 }}><Async state={state} empty={(d) => !d.announcements.length && <p className="muted">No announcements yet.</p>}>{({ announcements }) => announcements.map((a) => (
        <div key={a.id} className="card pad row between" style={{ marginBottom: 10 }}><div><strong>{a.title}</strong><div className="small muted">{a.body}</div></div>
          <div className="row"><label className="check small"><input type="checkbox" checked={a.isActive} onChange={(e) => act(() => adminApi.updateAnnouncement(a.id, { ...a, isActive: e.target.checked }), 'Updated')} />Live</label><button className="btn btn-sm btn-danger" onClick={() => act(() => adminApi.deleteAnnouncement(a.id), 'Deleted')}>Delete</button></div></div>))}</Async></div>
    </div>
  );
}

export function AdminAudit() {
  const [page, setPage] = useState(1); const state = useAsync(() => adminApi.audit({ page }), [page]);
  return (
    <div><Title>Audit log</Title>
      <DataTable state={state} onPage={setPage} empty="No admin actions recorded yet" columns={[
        { key: 'createdAt', label: 'When', render: (a) => formatDateTime(a.createdAt) }, { key: 'adminName', label: 'Admin' }, { key: 'action', label: 'Action', render: (a) => <span className="badge">{a.action.replace(/_/g, ' ').toLowerCase()}</span> },
        { key: 'target', label: 'Target', render: (a) => `${a.targetType || ''} ${a.targetId ? a.targetId.slice(0, 8) : ''}` }, { key: 'details', label: 'Details', render: (a) => <code className="small">{Object.keys(a.details || {}).length ? JSON.stringify(a.details).slice(0, 90) : '—'}</code> }]} />
    </div>
  );
}
