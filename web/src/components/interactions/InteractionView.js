import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ConfirmDialog, Modal, StarInput, StatusBadge, Stars, Img } from '../common/ui';
import Field from '../forms/Field';
import ReportForm from './ReportForm';
import { interactionApi, listingApi, reviewApi } from '../../services/endpoints';
import { ACTION_LABEL, EVENT_LABEL, TYPE_LABEL, formatDateTime, formatMoney, formatTime, timeAgo } from '../../utils/format';
import { useToast } from '../../contexts/ToastContext';

const DANGER = new Set(['DECLINE', 'CANCEL', 'DECLINE_PROPOSAL']);
const PRIMARY = ['ACCEPT', 'ACCEPT_PROPOSAL', 'CONFIRM', 'MARK_READY', 'DISPATCH', 'COMPLETE'];

function ReviewForm({ interaction, onDone }) {
  const [rating, setRating] = useState(0); const [body, setBody] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const toast = useToast();
  const send = async (e) => {
    e.preventDefault(); if (!rating) return setErr('Choose a star rating');
    setBusy(true); setErr('');
    try { await reviewApi.create({ interactionId: interaction.id, rating, body }); toast('Thanks for your review!'); onDone(); } catch (ex) { setErr(ex.message); setBusy(false); }
  };
  return (
    <form onSubmit={send} className="card pad tactile" noValidate>
      <h3>How did it go with {interaction.business.name}?</h3>
      <StarInput value={rating} onChange={setRating} />
      <Field as="textarea" label="Your review" value={body} onChange={(e) => setBody(e.target.value)} maxLength={1500} style={{ marginTop: 12 }} placeholder="What went well? What could be better?" />
      {err && <div className="form-error" role="alert">{err}</div>}
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Posting…' : 'Post review'}</button>
    </form>
  );
}

/** Shared by the customer (/activity/:id) and provider (/dashboard/interactions/:id) views. The server decides which actions are allowed. */
export default function InteractionView({ interaction: it, onChange }) {
  const [dialog, setDialog] = useState(null); const [report, setReport] = useState(false); const [propose, setPropose] = useState(false);
  const toast = useToast();
  const isProvider = it.viewerSide === 'PROVIDER';
  const run = async (action, note, extra = {}) => { const d = await interactionApi.act(it.id, { action, note, ...extra }); toast('Updated'); onChange(d.interaction); };
  const other = isProvider ? it.customer : it.business;

  return (
    <div className="detail-layout">
      <div className="stack">
        <div className="card pad">
          <div className="row between"><span className="eyebrow">{TYPE_LABEL[it.type]}</span><StatusBadge status={it.status} /></div>
          <h2 style={{ marginTop: 8 }}>{it.listingId ? <Link to={`/listings/${it.listingId}`}>{it.listingTitle}</Link> : it.listingTitle}</h2>
          <p className="muted">{isProvider ? <>From <strong>{it.customer.name}</strong></> : <>With <Link to={`/b/${it.business.slug}`}><strong>{it.business.name}</strong></Link></>} · requested {timeAgo(it.createdAt)}</p>
          <hr className="divider" />
          {it.appointment && <p><strong>{it.status === 'TIME_PROPOSED' ? 'Proposed time' : 'Time'}:</strong> {formatDateTime(it.appointment.startsAt)}{it.status === 'TIME_PROPOSED' && <span className="muted"> (you asked for {formatDateTime(it.appointment.requestedStartsAt)})</span>}</p>}
          {it.serviceRequest && <p><strong>Collection:</strong> {it.serviceRequest.collectionLocation}</p>}
          {it.order && <p><strong>{it.order.fulfilmentMethod === 'PICKUP' ? 'Pickup' : `Delivery to ${it.order.deliveryLocation}`}</strong>{isProvider && it.order.contactPhone && <> · contact {it.order.contactPhone}</>}</p>}
          {it.items.length > 0 && <ul style={{ paddingLeft: 18, margin: '8px 0' }}>{it.items.map((i) => <li key={i.id}>{i.quantity} × {i.label}{i.unitPrice !== null && <span className="muted"> · {formatMoney(i.unitPrice)}</span>}</li>)}</ul>}
          {it.estimatedTotal !== null && <p><strong>{it.type === 'PRODUCT_ORDER' ? 'Total' : 'Estimate'}:</strong> {formatMoney(it.estimatedTotal)} {it.type !== 'PRODUCT_ORDER' && <span className="muted small">(final price agreed with the provider)</span>}</p>}
          {it.customerNote && <p><strong>Note:</strong> {it.customerNote}</p>}
        </div>

        {it.allowedActions.length > 0 && (
          <div className="card pad">
            <h3>{isProvider ? 'Respond' : 'What next?'}</h3>
            {it.status === 'ACCEPTED_ARRANGEMENTS_PENDING' && isProvider && <p className="muted">Contact the customer to agree price, collection and delivery, then confirm.</p>}
            {it.status === 'TIME_PROPOSED' && !isProvider && <p className="muted">The provider suggested {formatDateTime(it.appointment.startsAt)}. Do you want it?</p>}
            <div className="row">
              {it.allowedActions.map((a) => a === 'PROPOSE_TIME'
                ? <button key={a} className="btn" onClick={() => setPropose(true)}>{ACTION_LABEL[a]}</button>
                : <button key={a} className={`btn ${DANGER.has(a) ? 'btn-danger' : PRIMARY.includes(a) ? 'btn-primary' : ''}`} onClick={() => setDialog(a)}>{ACTION_LABEL[a]}</button>)}
            </div>
          </div>)}

        {it.canReview && <ReviewForm interaction={it} onDone={async () => onChange((await interactionApi.get(it.id)).interaction)} />}
        {it.review && <div className="card pad"><h3>Your review</h3><Stars value={it.review.rating} /><p>{it.review.body}</p></div>}

        <div className="card pad">
          <h3>History</h3>
          <ol className="timeline">
            {it.events.map((e) => <li key={e.id} className={e.actorSide === 'PROVIDER' ? 'provider' : ''}><strong>{EVENT_LABEL[e.type] || e.type}</strong>{e.metadata?.proposedStartsAt && <> — {formatDateTime(e.metadata.proposedStartsAt)}</>}<div className="small muted">{e.actorSide === 'PROVIDER' ? it.business.name : e.actorSide === 'CUSTOMER' ? (isProvider ? it.customer.name : 'You') : 'System'} · {formatDateTime(e.createdAt)}</div>{e.note && <div className="small">“{e.note}”</div>}</li>)}
          </ol>
        </div>
      </div>

      <aside className="stack">
        <div className="card pad">
          <h3>{isProvider ? 'Contact customer' : 'Contact the business'}</h3>
          <div className="row" style={{ marginBottom: 12 }}><Img src={!isProvider ? it.business.profileImageUrl : null} alt="" label={other.name} style={{ width: 44, height: 44, borderRadius: 10 }} /><strong>{other.name}</strong></div>
          <div className="contact-row">
            {other.whatsappUrl && <a className="btn btn-accent" href={other.whatsappUrl} target="_blank" rel="noreferrer">WhatsApp</a>}
            {other.phoneUrl && <a className="btn" href={other.phoneUrl}>Call</a>}
          </div>
          {isProvider && other.phone && <p className="small muted" style={{ marginTop: 10 }}>{other.phone}</p>}
        </div>
        {!isProvider && <button className="btn btn-ghost" onClick={() => setReport(true)}>Report a problem</button>}
      </aside>

      {dialog && <ConfirmDialog title={ACTION_LABEL[dialog]} danger={DANGER.has(dialog)} confirmLabel={ACTION_LABEL[dialog]} withNote={dialog === 'DECLINE' || dialog === 'CANCEL' || dialog === 'DECLINE_PROPOSAL' || dialog === 'ACCEPT'} noteLabel={isProvider ? 'Message to customer' : 'Reason'} 
        message={dialog === 'COMPLETE' ? 'This marks the work as done. The customer can then leave a review.' : dialog === 'CANCEL' ? 'Are you sure you want to cancel?' : undefined} onConfirm={(note) => run(dialog, note)} onClose={() => setDialog(null)} />}
      {propose && <ProposeDialog it={it} onClose={() => setPropose(false)} onSend={(startsAt, note) => run('PROPOSE_TIME', note, { proposedStartsAt: startsAt })} />}
      {report && <Modal title="Report a problem" onClose={() => setReport(false)}><ReportForm target={{ type: 'INTERACTION', id: it.id }} interactionId={it.id} onDone={() => setReport(false)} /></Modal>}
    </div>
  );
}

function ProposeDialog({ it, onClose, onSend }) {
  const [date, setDate] = useState(it.appointment.startsAt.slice(0, 10)); const [slots, setSlots] = useState(null); const [slot, setSlot] = useState(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [note, setNote] = useState('');
  React.useEffect(() => { let live = true; setSlots(null); setSlot(null); listingApi.slots(it.listingId, date).then((d) => live && setSlots(d.slots)).catch((e) => { if (live) { setSlots([]); setErr(e.message); } }); return () => { live = false; }; }, [date, it.listingId]);
  const send = async () => { if (!slot) return setErr('Pick a time'); setBusy(true); setErr(''); try { await onSend(slot, note); onClose(); } catch (e) { setErr(e.message); setBusy(false); } };
  return (
    <Modal title="Propose another time" onClose={onClose}>
      <Field label="Date" type="date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} />
      <div className="slot-grid" style={{ marginBottom: 16 }}>{(slots || []).map((s) => <button key={s.start} type="button" disabled={!s.available} className={`slot ${slot === s.start ? 'selected' : ''}`} onClick={() => setSlot(s.start)}>{formatTime(s.start)}</button>)}</div>
      <Field as="textarea" label="Message (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      {err && <div className="form-error" role="alert">{err}</div>}
      <p className="small muted">The customer must accept before this is confirmed.</p>
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={send} disabled={busy}>{busy ? 'Sending…' : 'Send proposal'}</button></div>
    </Modal>
  );
}
