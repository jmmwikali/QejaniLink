import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Async, Avatar, EmptyState, Modal, Pagination, StatusBadge, Stars } from '../../components/common/ui';
import { ListingCard } from '../../components/cards/Cards';
import SaveButton from '../../components/common/SaveButton';
import ReportForm from '../../components/interactions/ReportForm';
import { useAsync } from '../../hooks/useAsync';
import { businessApi, catalogApi } from '../../services/endpoints';
import { formatDate } from '../../utils/format';
import { useAuth } from '../../contexts/AuthContext';


const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export default function BusinessProfile() {
  const { slug } = useParams(); const { user } = useAuth(); const nav = useNavigate();
  const [page, setPage] = useState(1); const [report, setReport] = useState(false);
  const biz = useAsync(() => businessApi.get(slug), [slug]);
  const listings = useAsync(() => catalogApi.search({ businessId: biz.data.business.id, kind: 'listings', pageSize: 24 }).catch(() => null), [biz.data?.business.id], { enabled: !!biz.data });
  const reviews = useAsync(() => businessApi.reviews(biz.data.business.id, { page, pageSize: 5 }), [biz.data?.business.id, page], { enabled: !!biz.data });
  return (
    <div className="container section">
      <Async state={biz}>
        {({ business: b }) => (
          <>
            <div className="profile-cover" style={b.coverImageUrl ? { backgroundImage: `url(${b.coverImageUrl})` } : undefined} role="img" aria-label={`${b.name} cover`} />
            <div className="profile-head">
              <Avatar src={b.profileImageUrl} name={b.name} size="lg" />
              <div className="grow" style={{ minWidth: 220 }}>
                <h1 style={{ fontSize: '2rem', margin: 0 }}>{b.name}</h1>
                <div className="row"><Stars value={b.ratingAvg} count={b.ratingCount} /><StatusBadge status={b.verificationStatus} /><span className="muted small">{b.categoryName}{b.subcategoryName ? ` · ${b.subcategoryName}` : ''}</span></div>
              </div>
              <div className="contact-row">
                {b.whatsappUrl && <a className="btn btn-accent" href={b.whatsappUrl} target="_blank" rel="noreferrer">WhatsApp</a>}
                {b.phoneUrl && <a className="btn" href={b.phoneUrl}>Call</a>}
                <SaveButton kind="business" id={b.id} initial={b.saved} />
              </div>
            </div>
            <div className="detail-layout">
              <div className="stack">
                <div className="card pad"><h3>About</h3><p style={{ whiteSpace: 'pre-line' }}>{b.description || 'This business hasn’t added a description yet.'}</p>
                  <p className="muted small">📍 {b.locationText} · Serving {b.universities.map((u) => u.shortName || u.name).join(', ')} · Joined {formatDate(b.createdAt)}</p></div>
                <section><h2>Listings</h2>
                  <Async state={listings} empty={(d) => (!d.listings || !d.listings.items.length) && <EmptyState glyph="🛍️" title="No listings yet">This business hasn’t published anything yet.</EmptyState>}>
                    {(d) => <div className="grid">{d.listings.items.map((l) => <ListingCard key={l.id} listing={l} />)}</div>}
                  </Async>
                </section>
                <section><h2>Reviews</h2>
                  <Async state={reviews} empty={(d) => !d.reviews.length && <EmptyState glyph="💬" title="No reviews yet">Reviews appear after a customer completes an appointment, request or order.</EmptyState>}>
                    {(d) => (<>{d.reviews.map((r) => <div key={r.id} className="card pad" style={{ marginBottom: 12 }}><div className="row between"><strong>{r.author}</strong><span className="small muted">{formatDate(r.createdAt)}</span></div><Stars value={r.rating} />{r.listingTitle && <div className="small muted">{r.listingTitle}</div>}{r.body && <p style={{ margin: '8px 0 0' }}>{r.body}</p>}</div>)}<Pagination pagination={d.pagination} onPage={setPage} /></>)}
                  </Async>
                </section>
              </div>
              <aside className="stack">
                <div className="card pad"><h3>Opening hours</h3>
                  <table style={{ width: '100%', fontSize: '.92rem' }}><tbody>{[1, 2, 3, 4, 5, 6, 0].map((d) => { const h = b.hours.find((x) => x.weekday === d); return <tr key={d}><td>{DAYS[d]}</td><td style={{ textAlign: 'right' }}>{!h || h.isClosed ? <span className="muted">Closed</span> : `${h.opensAt} – ${h.closesAt}`}</td></tr>; })}</tbody></table>
                  <p className="small muted" style={{ marginTop: 8 }}>East Africa Time</p>
                </div>
                <button className="btn btn-ghost" onClick={() => (user ? setReport(true) : nav('/login'))}>Report this business</button>
              </aside>
            </div>
            {report && <Modal title="Report this business" onClose={() => setReport(false)}><ReportForm target={{ type: 'BUSINESS', id: b.id }} onDone={() => setReport(false)} /></Modal>}
          </>
        )}
      </Async>
    </div>
  );
}
