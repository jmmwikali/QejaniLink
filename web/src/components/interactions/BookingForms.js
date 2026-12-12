import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Field from '../forms/Field';
import { Loading } from '../common/ui';
import { interactionApi, listingApi } from '../../services/endpoints';
import { eatDate, formatMoney, formatTime, validators } from '../../utils/format';
import { useToast } from '../../contexts/ToastContext';

const groupBy = (arr, key) => arr.reduce((m, x) => { (m[x[key]] = m[x[key]] || []).push(x); return m; }, {});
function useSubmit(onDone) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [fields, setFields] = useState({});
  const nav = useNavigate(); const toast = useToast();
  const submit = async (fn) => {
    setBusy(true); setError(''); setFields({});
    try { const d = await fn(); toast('Sent! The provider has been notified.'); nav(`/activity/${d.interaction.id}`); onDone?.(d); }
    catch (e) { setError(e.message); setFields(e.fieldErrors || {}); } finally { setBusy(false); }
  };
  return { busy, error, fields, submit };
}

/* ---------- APPOINTMENT ---------- */
export function AppointmentForm({ listing }) {
  const [date, setDate] = useState(eatDate(1)); const [slots, setSlots] = useState(null); const [slot, setSlot] = useState(null);
  const [optionIds, setOptionIds] = useState([]); const [note, setNote] = useState(''); const [slotErr, setSlotErr] = useState('');
  const { busy, error, submit } = useSubmit();
  const groups = useMemo(() => groupBy(listing.serviceOptions, 'groupName'), [listing]);

  useEffect(() => {
    let live = true; setSlots(null); setSlot(null); setSlotErr('');
    listingApi.slots(listing.id, date).then((d) => live && setSlots(d.slots)).catch((e) => { if (live) { setSlots([]); setSlotErr(e.message); } });
    return () => { live = false; };
  }, [listing.id, date]);

  const toggle = (id, group) => setOptionIds((cur) => { const sameGroup = listing.serviceOptions.filter((o) => o.groupName === group).map((o) => o.id); return cur.includes(id) ? cur.filter((x) => x !== id) : [...cur.filter((x) => !sameGroup.includes(x)), id]; });
  const total = listing.serviceOptions.filter((o) => optionIds.includes(o.id)).reduce((s, o) => s + (o.price || 0), 0);
  const [formErr, setFormErr] = useState('');
  const go = (e) => {
    e.preventDefault(); setFormErr('');
    if (listing.serviceOptions.length && !optionIds.length) return setFormErr('Choose a service option');
    if (!slot) return setFormErr('Pick a time');
    submit(() => interactionApi.appointment({ listingId: listing.id, startsAt: slot, optionIds, note }));
  };
  return (
    <form onSubmit={go} noValidate>
      {Object.entries(groups).map(([g, opts]) => (
        <fieldset key={g} style={{ border: 0, padding: 0, margin: '0 0 16px' }}><legend className="label" style={{ fontWeight: 700, marginBottom: 6 }}>{g}</legend>
          {opts.map((o) => (
            <label key={o.id} className={`option-row ${optionIds.includes(o.id) ? 'selected' : ''}`}>
              <span className="check"><input type="checkbox" checked={optionIds.includes(o.id)} onChange={() => toggle(o.id, g)} />{o.name}</span><span className="price">{o.price !== null ? formatMoney(o.price) : 'Quote'}</span>
            </label>))}
        </fieldset>))}
      <Field label="Date" type="date" value={date} min={eatDate(0)} max={eatDate(60)} onChange={(e) => setDate(e.target.value)} />
      <div className="field"><span className="label">Time (East Africa Time)</span>
        {slots === null ? <Loading /> : slotErr ? <div className="error-text">{slotErr}</div> : slots.length === 0 ? <p className="muted small">No slots on this day. Try another date.</p> : (
          <div className="slot-grid" role="radiogroup" aria-label="Available times">
            {slots.map((s) => <button type="button" key={s.start} role="radio" aria-checked={slot === s.start} disabled={!s.available} className={`slot ${slot === s.start ? 'selected' : ''}`} onClick={() => setSlot(s.start)}>{formatTime(s.start)}</button>)}
          </div>)}
      </div>
      <Field as="textarea" label="Anything the provider should know?" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder="Design ideas, device model, allergies…" />
      {(formErr || error) && <div className="form-error" role="alert">{formErr || error}</div>}
      {total > 0 && <p className="row between"><span className="muted">Estimated</span><span className="price">{formatMoney(total)}</span></p>}
      <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Sending…' : 'Request appointment'}</button>
      <p className="hint small muted" style={{ marginTop: 8 }}>The provider will confirm, decline or suggest another time. Nothing is booked until they accept.</p>
    </form>
  );
}

/* ---------- SERVICE_REQUEST ---------- */
export function ServiceRequestForm({ listing }) {
  const [qty, setQty] = useState({}); const [location, setLocation] = useState(''); const [note, setNote] = useState('');
  const { busy, error, fields, submit } = useSubmit(); const [formErr, setFormErr] = useState('');
  const groups = useMemo(() => groupBy(listing.serviceOptions, 'groupName'), [listing]);
  const set = (id, n) => setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(500, n)) }));
  const items = Object.entries(qty).filter(([, n]) => n > 0).map(([optionId, quantity]) => ({ optionId, quantity }));
  const known = listing.serviceOptions.reduce((s, o) => s + (o.price || 0) * (qty[o.id] || 0), 0);
  const go = (e) => {
    e.preventDefault(); setFormErr('');
    if (listing.serviceOptions.length && !items.length) return setFormErr('Select at least one item');
    const loc = validators.required(location, 'Collection location'); if (loc) return setFormErr(loc);
    submit(() => interactionApi.serviceRequest({ listingId: listing.id, collectionLocation: location, items, note }));
  };
  return (
    <form onSubmit={go} noValidate>
      {Object.entries(groups).map(([g, opts]) => (
        <fieldset key={g} style={{ border: 0, padding: 0, margin: '0 0 16px' }}><legend className="label" style={{ fontWeight: 700, marginBottom: 6 }}>{g}</legend>
          {opts.map((o) => (
            <div key={o.id} className={`option-row ${qty[o.id] > 0 ? 'selected' : ''}`}>
              <span>{o.name}{o.price !== null && <span className="muted small"> · {formatMoney(o.price)}{o.allowQuantity ? ' each' : ''}</span>}</span>
              {o.allowQuantity ? (
                <span className="qty"><button type="button" aria-label={`Fewer ${o.name}`} onClick={() => set(o.id, (qty[o.id] || 0) - 1)}>−</button><strong aria-live="polite">{qty[o.id] || 0}</strong><button type="button" aria-label={`More ${o.name}`} onClick={() => set(o.id, (qty[o.id] || 0) + 1)}>＋</button></span>
              ) : <input type="checkbox" aria-label={o.name} checked={(qty[o.id] || 0) > 0} onChange={(e) => set(o.id, e.target.checked ? 1 : 0)} />}
            </div>))}
        </fieldset>))}
      <Field label="Collection location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Hostel, block and room" error={fields.collectionLocation} maxLength={300} />
      <Field as="textarea" label="Additional instructions" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="Delicate fabrics, preferred collection time…" />
      {(formErr || error) && <div className="form-error" role="alert">{formErr || error}</div>}
      {known > 0 && <p className="row between"><span className="muted">Rough estimate</span><span className="price">{formatMoney(known)}</span></p>}
      <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
      <p className="hint small muted" style={{ marginTop: 8 }}>If they accept, they’ll contact you on WhatsApp or by phone to agree the final price, collection and delivery.</p>
    </form>
  );
}

/* ---------- PRODUCT_ORDER ---------- */
export function OrderForm({ listing, user }) {
  const variants = listing.productVariants;
  const [variantId, setVariantId] = useState(variants.find((v) => v.inStock)?.id || null);
  const [quantity, setQuantity] = useState(1);
  const [method, setMethod] = useState(listing.fulfilmentMethods[0] || 'PICKUP'); const [address, setAddress] = useState('');
  const [phone, setPhone] = useState(user?.phone || ''); const [note, setNote] = useState('');
  const { busy, error, fields, submit } = useSubmit(); const [formErr, setFormErr] = useState('');
  const v = variants.find((x) => x.id === variantId);
  const unit = v?.price ?? listing.priceMin;
  const go = (e) => {
    e.preventDefault(); setFormErr('');
    if (variants.length && !variantId) return setFormErr('Choose an option');
    if (method === 'DELIVERY' && !address.trim()) return setFormErr('Enter a delivery location');
    if (phone && validators.phone(phone)) return setFormErr(validators.phone(phone));
    submit(() => interactionApi.order({ listingId: listing.id, items: [{ variantId: variantId || undefined, quantity }], fulfilmentMethod: method, deliveryLocation: address, contactPhone: phone, note }));
  };
  return (
    <form onSubmit={go} noValidate>
      {variants.length > 0 && (
        <fieldset style={{ border: 0, padding: 0, margin: '0 0 16px' }}><legend className="label" style={{ fontWeight: 700, marginBottom: 6 }}>Options</legend>
          {variants.map((x) => (
            <label key={x.id} className={`option-row ${variantId === x.id ? 'selected' : ''}`} style={{ opacity: x.inStock ? 1 : .5 }}>
              <span className="check"><input type="radio" name="variant" disabled={!x.inStock} checked={variantId === x.id} onChange={() => { setVariantId(x.id); setQuantity(1); }} />{[x.label, x.size, x.colour].filter(Boolean).join(' · ')}</span>
              <span className="small">{x.inStock ? <>{x.price !== null && <strong className="price">{formatMoney(x.price)} </strong>}{x.stock !== null && x.stock <= 3 && <span className="badge warning">{x.stock} left</span>}</> : <span className="badge danger">Sold out</span>}</span>
            </label>))}
        </fieldset>)}
      <div className="field"><span className="label">Quantity</span><span className="qty"><button type="button" aria-label="Fewer" onClick={() => setQuantity((q) => Math.max(1, q - 1))}>−</button><strong>{quantity}</strong><button type="button" aria-label="More" onClick={() => setQuantity((q) => Math.min(v?.stock ?? 99, q + 1))}>＋</button></span></div>
      <div className="field"><span className="label">Pickup or delivery</span>
        <div className="row">{listing.fulfilmentMethods.map((m) => <label key={m} className="check"><input type="radio" name="fulfil" checked={method === m} onChange={() => setMethod(m)} />{m === 'PICKUP' ? 'Pickup' : 'Delivery'}</label>)}</div>
      </div>
      {method === 'DELIVERY' && <Field label="Delivery location" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Hostel, block, room" error={fields.deliveryLocation} />}
      <Field label="Contact phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} hint="Only the seller sees this, for this order." error={fields.contactPhone} />
      <Field as="textarea" label="Note to seller" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
      {(formErr || error) && <div className="form-error" role="alert">{formErr || error}</div>}
      {unit != null && <p className="row between"><span className="muted">Total (pay the seller directly)</span><span className="price">{formatMoney(unit * quantity)}</span></p>}
      <button className="btn btn-primary btn-block" disabled={busy || (variants.length > 0 && !variantId)}>{busy ? 'Placing…' : 'Place order'}</button>
      <p className="hint small muted" style={{ marginTop: 8 }}>QejaniLink doesn’t take payments. The seller will accept your order and arrange payment with you.</p>
    </form>
  );
}
