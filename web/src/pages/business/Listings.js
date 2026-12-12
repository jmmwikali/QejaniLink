import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Async, EmptyState, Img, Loading, StatusBadge, ConfirmDialog } from '../../components/common/ui';
import Field from '../../components/forms/Field';
import UploadField from '../../components/forms/UploadField';
import { useBusiness } from '../../contexts/BusinessContext';
import { useAsync } from '../../hooks/useAsync';
import { businessApi, catalogApi, listingApi } from '../../services/endpoints';
import { useToast } from '../../contexts/ToastContext';
import { TYPE_LABEL } from '../../utils/format';

export function ListingsManager() {
  const { business } = useBusiness(); const toast = useToast();
  const state = useAsync(() => businessApi.listings(business.id), [business.id]);
  const [del, setDel] = useState(null);
  const toggle = async (l) => { try { await listingApi.update(l.id, { isActive: !l.isActive }); state.reload(); } catch (e) { toast(e.message, 'error'); } };
  return (
    <div>
      <div className="row between"><h1 style={{ fontSize: '2rem' }}>Listings</h1><Link to="/dashboard/listings/new" className="btn btn-primary">＋ New listing</Link></div>
      <Async state={state} empty={(d) => !d.listings.length && <EmptyState glyph="🛍️" title="No listings yet" action={<Link to="/dashboard/listings/new" className="btn btn-primary">Create your first listing</Link>}>Add a service or product. Each listing picks how customers interact with it.</EmptyState>}>
        {(d) => d.listings.map((l) => (
          <div key={l.id} className="card activity-item" style={{ cursor: 'default' }}>
            <div className="avatar" style={{ width: 64, height: 64 }}><Img src={l.image} alt="" label={l.title} /></div>
            <div className="grow"><strong>{l.title}</strong><div className="small muted">{l.listingType === 'SERVICE' ? 'Service' : 'Product'} · {TYPE_LABEL[l.interactionMethod]} · {l.priceLabel}</div>
              <div className="row" style={{ gap: 6, marginTop: 4 }}>{l.moderationStatus === 'REMOVED' ? <StatusBadge status="REMOVED" /> : <span className={`badge ${l.isActive ? 'success' : ''}`}>{l.isActive ? 'Active' : 'Inactive'}</span>}</div></div>
            <div className="row">
              <Link className="btn btn-sm" to={`/dashboard/listings/${l.id}`}>Edit</Link>
              {l.moderationStatus !== 'REMOVED' && <button className="btn btn-sm" onClick={() => toggle(l)}>{l.isActive ? 'Deactivate' : 'Activate'}</button>}
              <button className="btn btn-sm btn-danger" onClick={() => setDel(l)}>Delete</button>
            </div>
          </div>))}
      </Async>
      {del && <ConfirmDialog danger title="Delete this listing?" message={`“${del.title}” will be removed. Past appointments, requests and orders keep their history.`} confirmLabel="Delete" onConfirm={async () => { await listingApi.remove(del.id); toast('Listing deleted'); state.refetch(); }} onClose={() => setDel(null)} />}
    </div>
  );
}

const KINDS = [
  { id: 'APPOINTMENT', type: 'SERVICE', title: 'Appointment', text: 'Customers pick a date and time. Great for hair, nails, photography.' },
  { id: 'SERVICE_REQUEST', type: 'SERVICE', title: 'Service request', text: 'Customers describe what they need. You agree details on WhatsApp. Great for laundry, repairs.' },
  { id: 'PRODUCT_ORDER', type: 'PRODUCT', title: 'Product order', text: 'Customers order items with sizes, colours and stock. Great for thrift, snacks.' },
];
const blank = { title: '', description: '', categoryId: '', subcategoryId: '', interactionMethod: 'APPOINTMENT', pricingType: 'FIXED', priceMin: '', priceMax: '', locationText: '', slotMinutes: 60, fulfilmentMethods: ['PICKUP'], isActive: true, images: [], serviceOptions: [], productVariants: [] };

export function ListingEditor() {
  const { id } = useParams(); const isNew = !id || id === 'new'; const nav = useNavigate(); const toast = useToast(); const { business, reload } = useBusiness();
  const meta = useAsync(async () => (await catalogApi.categories()).categories, []);
  const existing = useAsync(() => listingApi.manage(id), [id], { enabled: !isNew });
  const [v, setV] = useState(blank); const [errs, setErrs] = useState({}); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { if (existing.data) { const l = existing.data.listing; setV({ ...l, priceMin: l.priceMin ?? '', priceMax: l.priceMax ?? '', subcategoryId: l.subcategoryId || '', slotMinutes: l.slotMinutes || 60 }); } }, [existing.data]);

  const kind = KINDS.find((k) => k.id === v.interactionMethod);
  const cats = useMemo(() => (meta.data || []).filter((c) => c.kind === 'BOTH' || c.kind === kind.type), [meta.data, kind.type]);
  const cat = meta.data?.find((c) => c.id === v.categoryId);
  const set = (k) => (e) => { setV((x) => ({ ...x, [k]: e.target.value, ...(k === 'categoryId' ? { subcategoryId: '' } : {}) })); setErrs((x) => ({ ...x, [k]: '' })); };
  const setList = (key, i, patch) => setV((x) => ({ ...x, [key]: x[key].map((it, j) => (j === i ? { ...it, ...patch } : it)) }));
  const addTo = (key, item) => setV((x) => ({ ...x, [key]: [...x[key], item] }));
  const removeFrom = (key, i) => setV((x) => ({ ...x, [key]: x[key].filter((_, j) => j !== i) }));

  const submit = async (e) => {
    e.preventDefault();
    const er = {
      title: v.title.trim().length < 3 ? 'Give your listing a title (3+ characters)' : '', categoryId: v.categoryId ? '' : 'Choose a category',
      priceMin: v.pricingType !== 'QUOTE' && (v.priceMin === '' || Number(v.priceMin) < 0) ? 'Enter a price' : '',
      priceMax: v.pricingType === 'RANGE' && (v.priceMax === '' || Number(v.priceMax) < Number(v.priceMin)) ? 'Maximum must be at least the minimum' : '',
      fulfilment: v.interactionMethod === 'PRODUCT_ORDER' && !v.fulfilmentMethods.length ? 'Choose pickup, delivery or both' : '',
      options: v.serviceOptions.some((o) => !o.name.trim()) ? 'Every option needs a name' : v.productVariants.some((p) => !p.label.trim()) ? 'Every variant needs a label' : '',
    };
    setErrs(er); setError('');
    if (Object.values(er).some(Boolean)) return;
    const num = (x) => (x === '' || x === null || x === undefined ? null : Number(x));
    const body = {
      title: v.title.trim(), description: v.description, categoryId: v.categoryId, subcategoryId: v.subcategoryId || null, pricingType: v.pricingType,
      priceMin: v.pricingType === 'QUOTE' ? null : num(v.priceMin), priceMax: v.pricingType === 'RANGE' ? num(v.priceMax) : null, locationText: v.locationText, isActive: v.isActive, images: v.images,
      slotMinutes: v.interactionMethod === 'APPOINTMENT' ? Number(v.slotMinutes) : null, fulfilmentMethods: v.interactionMethod === 'PRODUCT_ORDER' ? v.fulfilmentMethods : [],
      serviceOptions: v.interactionMethod === 'PRODUCT_ORDER' ? [] : v.serviceOptions.map((o) => ({ id: o.id, groupName: o.groupName || 'Options', name: o.name.trim(), price: num(o.price), allowQuantity: !!o.allowQuantity })),
      productVariants: v.interactionMethod === 'PRODUCT_ORDER' ? v.productVariants.map((p) => ({ id: p.id, label: p.label.trim(), size: p.size || null, colour: p.colour || null, price: num(p.price), stock: num(p.stock) })) : [],
    };
    setBusy(true);
    try {
      if (isNew) await listingApi.create({ ...body, businessId: business.id, listingType: kind.type, interactionMethod: v.interactionMethod }); else await listingApi.update(id, body);
      toast(isNew ? 'Listing created' : 'Listing saved'); reload(); nav('/dashboard/listings');
    } catch (ex) { setError(ex.message); } finally { setBusy(false); }
  };

  if (!isNew && existing.loading && !existing.data) return <Loading />;
  if (!isNew && existing.error) return <EmptyState title="Listing not found" action={<Link className="btn" to="/dashboard/listings">Back</Link>} />;
  return (
    <form onSubmit={submit} noValidate className="stack" style={{ maxWidth: 820 }}>
      <h1 style={{ fontSize: '2rem' }}>{isNew ? 'New listing' : 'Edit listing'}</h1>
      {error && <div className="form-error" role="alert">{error}</div>}

      <div className="card pad"><h3>How should customers interact with this?</h3>
        <div className="grid" role="radiogroup">{KINDS.map((k) => (
          <label key={k.id} className={`option-row ${v.interactionMethod === k.id ? 'selected' : ''}`} style={{ alignItems: 'flex-start', opacity: !isNew && v.interactionMethod !== k.id ? .45 : 1 }}>
            <span className="check"><input type="radio" name="method" disabled={!isNew} checked={v.interactionMethod === k.id} onChange={() => setV({ ...v, interactionMethod: k.id, categoryId: '', subcategoryId: '' })} /><span><strong>{k.title}</strong><br /><span className="muted small">{k.text}</span></span></span>
          </label>))}</div>
        {!isNew && <p className="small muted">The interaction type can’t be changed after creation because existing requests depend on it. Create a new listing to use a different one.</p>}
      </div>

      <div className="card pad"><h3>Details</h3>
        <Field label="Title" value={v.title} onChange={set('title')} error={errs.title} maxLength={100} />
        <Field as="textarea" label="Description" value={v.description} onChange={set('description')} maxLength={3000} />
        <div className="form-grid">
          <Field as="select" label="Category" value={v.categoryId} onChange={set('categoryId')} error={errs.categoryId}><option value="">Choose…</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Field>
          <Field as="select" label="Subcategory" value={v.subcategoryId} onChange={set('subcategoryId')} disabled={!cat?.subcategories.length}><option value="">None</option>{cat?.subcategories.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Field>
        </div>
        <Field label="Where (optional)" value={v.locationText} onChange={set('locationText')} />
        <label className="check"><input type="checkbox" checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} />Active (visible to customers)</label>
      </div>

      <div className="card pad"><h3>Price</h3>
        <div className="form-grid">
          <Field as="select" label="Pricing" value={v.pricingType} onChange={set('pricingType')}><option value="FIXED">Fixed price</option><option value="STARTING">Starting price</option><option value="RANGE">Price range</option><option value="QUOTE">Custom quote</option></Field>
          {v.pricingType !== 'QUOTE' && <Field label={v.pricingType === 'RANGE' ? 'From (KES)' : 'Price (KES)'} type="number" min="0" value={v.priceMin} onChange={set('priceMin')} error={errs.priceMin} />}
          {v.pricingType === 'RANGE' && <Field label="To (KES)" type="number" min="0" value={v.priceMax} onChange={set('priceMax')} error={errs.priceMax} />}
        </div>
      </div>

      {v.interactionMethod === 'APPOINTMENT' && <div className="card pad"><h3>Appointments</h3>
        <Field as="select" label="Length of each slot" value={v.slotMinutes} onChange={set('slotMinutes')}>{[15, 30, 45, 60, 90, 120, 180, 240].map((m) => <option key={m} value={m}>{m} minutes</option>)}</Field>
        <p className="muted small">Slots are generated from your opening hours, breaks and days off. Set them in <Link to="/dashboard/settings">Business settings</Link>.</p></div>}

      {v.interactionMethod === 'PRODUCT_ORDER' && <div className="card pad"><h3>Fulfilment</h3>
        <div className="row">{['PICKUP', 'DELIVERY'].map((m) => <label key={m} className="check chip"><input type="checkbox" checked={v.fulfilmentMethods.includes(m)} onChange={(e) => setV({ ...v, fulfilmentMethods: e.target.checked ? [...v.fulfilmentMethods, m] : v.fulfilmentMethods.filter((x) => x !== m) })} />{m === 'PICKUP' ? 'Pickup' : 'Delivery'}</label>)}</div>
        {errs.fulfilment && <div className="error-text">{errs.fulfilment}</div>}</div>}

      {v.interactionMethod !== 'PRODUCT_ORDER' ? (
        <div className="card pad"><div className="panel-title"><h3 style={{ margin: 0 }}>Service options</h3><button type="button" className="btn btn-sm" onClick={() => addTo('serviceOptions', { groupName: v.serviceOptions.at(-1)?.groupName || 'Options', name: '', price: '', allowQuantity: v.interactionMethod === 'SERVICE_REQUEST' })}>＋ Add option</button></div>
          <p className="muted small">{v.interactionMethod === 'APPOINTMENT' ? 'Styles, device types, designs — customers pick from these.' : 'Items customers can request, e.g. Shirts, Trousers, Bedsheets. Turn on quantity for per-item pricing.'}</p>
          {v.serviceOptions.map((o, i) => (
            <div key={o.id || i} className="option-row" style={{ flexWrap: 'wrap' }}>
              <input className="input" style={{ flex: '1 1 110px' }} aria-label="Group" placeholder="Group (e.g. Style)" value={o.groupName} onChange={(e) => setList('serviceOptions', i, { groupName: e.target.value })} />
              <input className="input" style={{ flex: '2 1 150px' }} aria-label="Option name" placeholder="Name" value={o.name} onChange={(e) => setList('serviceOptions', i, { name: e.target.value })} />
              <input className="input" style={{ flex: '1 1 90px' }} aria-label="Price" type="number" min="0" placeholder="KES" value={o.price ?? ''} onChange={(e) => setList('serviceOptions', i, { price: e.target.value })} />
              <label className="check small"><input type="checkbox" checked={!!o.allowQuantity} onChange={(e) => setList('serviceOptions', i, { allowQuantity: e.target.checked })} />Quantity</label>
              <button type="button" className="btn btn-sm btn-ghost" aria-label="Remove option" onClick={() => removeFrom('serviceOptions', i)}>✕</button>
            </div>))}
        </div>
      ) : (
        <div className="card pad"><div className="panel-title"><h3 style={{ margin: 0 }}>Variants & stock</h3><button type="button" className="btn btn-sm" onClick={() => addTo('productVariants', { label: v.title || '', size: '', colour: '', price: '', stock: '' })}>＋ Add variant</button></div>
          <p className="muted small">Sizes and colours. Leave stock empty if you don’t want to track it. Stock reduces automatically when orders arrive and returns if they’re declined or cancelled.</p>
          {v.productVariants.map((p, i) => (
            <div key={p.id || i} className="option-row" style={{ flexWrap: 'wrap' }}>
              <input className="input" style={{ flex: '2 1 130px' }} aria-label="Variant label" placeholder="Label" value={p.label} onChange={(e) => setList('productVariants', i, { label: e.target.value })} />
              <input className="input" style={{ flex: '1 1 70px' }} aria-label="Size" placeholder="Size" value={p.size || ''} onChange={(e) => setList('productVariants', i, { size: e.target.value })} />
              <input className="input" style={{ flex: '1 1 80px' }} aria-label="Colour" placeholder="Colour" value={p.colour || ''} onChange={(e) => setList('productVariants', i, { colour: e.target.value })} />
              <input className="input" style={{ flex: '1 1 90px' }} aria-label="Price override" type="number" min="0" placeholder="Price" value={p.price ?? ''} onChange={(e) => setList('productVariants', i, { price: e.target.value })} />
              <input className="input" style={{ flex: '1 1 80px' }} aria-label="Stock" type="number" min="0" placeholder="Stock" value={p.stock ?? ''} onChange={(e) => setList('productVariants', i, { stock: e.target.value })} />
              <button type="button" className="btn btn-sm btn-ghost" aria-label="Remove variant" onClick={() => removeFrom('productVariants', i)}>✕</button>
            </div>))}
        </div>)}
      {errs.options && <div className="error-text">{errs.options}</div>}

      <div className="card pad"><h3>Photos</h3>
        {v.images.map((u, i) => <UploadField key={u} label={`Photo ${i + 1}`} kind="listing" value={u} onChange={(nu) => setV({ ...v, images: nu ? v.images.map((x, j) => (j === i ? nu : x)) : v.images.filter((_, j) => j !== i) })} />)}
        {v.images.length < 6 && <UploadField key={`new${v.images.length}`} label="Add a photo" kind="listing" value={null} onChange={(nu) => nu && setV({ ...v, images: [...v.images, nu] })} />}
      </div>
      <div className="row"><button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : isNew ? 'Create listing' : 'Save changes'}</button><Link className="btn btn-ghost" to="/dashboard/listings">Cancel</Link></div>
    </form>
  );
}
