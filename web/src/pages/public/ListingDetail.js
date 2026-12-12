import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Async, Img, Modal, StatusBadge, Stars } from '../../components/common/ui';
import SaveButton from '../../components/common/SaveButton';
import ReportForm from '../../components/interactions/ReportForm';
import { AppointmentForm, OrderForm, ServiceRequestForm } from '../../components/interactions/BookingForms';
import { useAsync } from '../../hooks/useAsync';
import { listingApi } from '../../services/endpoints';
import { useAuth } from '../../contexts/AuthContext';
import { TYPE_LABEL } from '../../utils/format';

const HEADINGS = { APPOINTMENT: 'Book an appointment', SERVICE_REQUEST: 'Request this service', PRODUCT_ORDER: 'Order this product' };

export default function ListingDetail() {
  const { id } = useParams(); const { user } = useAuth(); const loc = useLocation(); const nav = useNavigate();
  const state = useAsync(() => listingApi.get(id), [id]);
  const [img, setImg] = useState(0); const [report, setReport] = useState(false);
  return (
    <div className="container section">
      <Async state={state}>
        {({ listing: l }) => {
          const unavailable = !l.isActive || l.moderationStatus !== 'APPROVED';
          return (
            <div className="detail-layout">
              <div className="stack">
                <div className="gallery">
                  <div className="main"><Img src={l.images[img]} alt={l.title} label={l.title} /></div>
                  {l.images.length > 1 && <div className="thumbs">{l.images.map((u, i) => <button key={u} className={i === img ? 'on' : ''} onClick={() => setImg(i)} aria-label={`Photo ${i + 1}`}><img src={u} alt="" /></button>)}</div>}
                </div>
                <div>
                  <div className="row"><span className="badge">{l.listingType === 'SERVICE' ? 'Service' : 'Product'}</span><span className="badge accent">{TYPE_LABEL[l.interactionMethod]}</span>{unavailable && <StatusBadge status="REMOVED" />}</div>
                  <h1 style={{ fontSize: '2.3rem', marginTop: 10 }}>{l.title}</h1>
                  <p className="price" style={{ fontSize: '1.5rem' }}>{l.priceLabel}</p>
                  <p style={{ whiteSpace: 'pre-line' }}>{l.description || 'No description provided.'}</p>
                  <p className="muted small">{l.categoryName}{l.subcategoryName ? ` · ${l.subcategoryName}` : ''}{l.locationText ? ` · 📍 ${l.locationText}` : ''}{l.interactionMethod === 'APPOINTMENT' ? ` · ${l.slotMinutes} min per slot` : ''}</p>
                </div>
                <Link to={`/b/${l.business.slug}`} className="card biz-card">
                  <div className="avatar"><Img src={l.business.profileImageUrl} alt="" label={l.business.name} /></div>
                  <div className="grow"><strong>{l.business.name}</strong> {l.business.verified && <StatusBadge status="VERIFIED" />}<div className="small muted">{l.business.locationText}</div><Stars value={l.business.ratingAvg} count={l.business.ratingCount} /></div>
                  <span>→</span>
                </Link>
                <div className="row"><SaveButton kind="listing" id={l.id} initial={l.saved} />
                  {l.business.whatsappUrl && <a className="btn btn-sm btn-accent" href={l.business.whatsappUrl} target="_blank" rel="noreferrer">Ask on WhatsApp</a>}
                  {l.business.phoneUrl && <a className="btn btn-sm" href={l.business.phoneUrl}>Call</a>}
                  <button className="btn btn-sm btn-ghost" onClick={() => (user ? setReport(true) : nav('/login', { state: { from: loc.pathname } }))}>Report</button></div>
              </div>

              <aside>
                <div className="card tactile booking-card">
                  <h2 style={{ fontSize: '1.5rem' }}>{HEADINGS[l.interactionMethod]}</h2>
                  {unavailable ? <p className="muted">This listing isn’t available right now.</p>
                    : !user ? <><p className="muted">Sign in to continue. It only takes a minute.</p><Link className="btn btn-primary btn-block" to="/login" state={{ from: loc.pathname }}>Sign in</Link><p className="small muted" style={{ marginTop: 10 }}>New here? <Link to="/register" state={{ from: loc.pathname }}>Create an account</Link></p></>
                    : l.interactionMethod === 'APPOINTMENT' ? <AppointmentForm listing={l} />
                    : l.interactionMethod === 'SERVICE_REQUEST' ? <ServiceRequestForm listing={l} />
                    : <OrderForm listing={l} user={user} />}
                </div>
              </aside>
              {report && <Modal title="Report this listing" onClose={() => setReport(false)}><ReportForm target={{ type: 'LISTING', id: l.id }} onDone={() => setReport(false)} /></Modal>}
            </div>
          );
        }}
      </Async>
    </div>
  );
}
