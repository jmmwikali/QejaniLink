import React from 'react';
import { Link } from 'react-router-dom';
import { Avatar, EmptyState, StatusBadge, Stars } from '../../components/common/ui';
import { useBusiness } from '../../contexts/BusinessContext';
import { businessApi } from '../../services/endpoints';
import { useToast } from '../../contexts/ToastContext';
import { TYPE_LABEL, timeAgo } from '../../utils/format';
import { pathFor } from './BusinessShell';

export default function Overview() {
  const { business: b, dashboard: d, reload } = useBusiness(); const toast = useToast();
  const ask = async () => { try { await businessApi.requestVerification(b.id); toast('Verification requested. We’ll review it soon.'); reload(); } catch (e) { toast(e.message, 'error'); } };
  return (
    <div className="stack">
      <div className="card pad row between">
        <div className="row"><Avatar src={b.profileImageUrl} name={b.name} /><div><h1 style={{ fontSize: '1.8rem', margin: 0 }}>{b.name}</h1><div className="row"><StatusBadge status={b.verificationStatus} /><Stars value={b.ratingAvg} count={b.ratingCount} /></div></div></div>
        <div className="row"><Link className="btn" to={`/b/${b.slug}`}>View public profile</Link>{['UNVERIFIED', 'REJECTED'].includes(b.verificationStatus) && <button className="btn btn-accent" onClick={ask}>Request verification</button>}</div>
      </div>
      {b.verificationStatus === 'REJECTED' && b.verificationNote && <div className="form-error">Verification wasn’t approved: {b.verificationNote}</div>}
      {b.verificationStatus === 'SUSPENDED' && <div className="form-error">This business is suspended{b.verificationNote ? `: ${b.verificationNote}` : ''}. Your listings are hidden. Contact support.</div>}
      <div className="stat-grid">
        <div className="stat"><div className="n">{d.totalListings}</div><div className="l">Total listings</div></div>
        <div className="stat"><div className="n">{d.activeListings}</div><div className="l">Active listings</div></div>
        <div className="stat"><div className="n">{d.incoming}</div><div className="l">Incoming interactions</div></div>
        <div className={`stat ${d.pending ? 'hot' : ''}`}><div className="n">{d.pending}</div><div className="l">Waiting for your reply</div></div>
        <div className="stat"><div className="n">{d.completed}</div><div className="l">Completed</div></div>
      </div>
      <div className="card pad"><div className="panel-title"><h3 style={{ margin: 0 }}>Recent activity</h3></div>
        {d.recent.length === 0 ? <EmptyState glyph="📭" title="No activity yet" action={d.totalListings === 0 ? <Link className="btn btn-primary" to="/dashboard/listings/new">Create your first listing</Link> : null}>{d.totalListings === 0 ? 'Add a listing so customers can find you.' : 'Requests, bookings and orders will show up here.'}</EmptyState> : (
          d.recent.map((r) => <Link key={r.id} to={`/dashboard/interactions/${r.id}`} className="activity-item card"><div className="grow"><strong>{r.listingTitle}</strong><div className="small muted">{TYPE_LABEL[r.type]} · {timeAgo(r.updatedAt)}</div></div><StatusBadge status={r.status} /></Link>))}
      </div>
    </div>
  );
}
export { pathFor };
