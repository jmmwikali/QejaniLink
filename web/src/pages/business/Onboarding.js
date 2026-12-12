import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Field from '../../components/forms/Field';
import UploadField from '../../components/forms/UploadField';
import Header from '../../components/navigation/Header';
import { useAsync } from '../../hooks/useAsync';
import { businessApi, catalogApi } from '../../services/endpoints';
import { useAuth } from '../../contexts/AuthContext';
import { validators } from '../../utils/format';

/** Business registration. Also reused (as BusinessForm) by Business settings. */
export function BusinessForm({ initial, onSubmit, submitLabel }) {
  const meta = useAsync(async () => { const [u, c] = await Promise.all([catalogApi.universities(), catalogApi.categories()]); return { universities: u.universities, categories: c.categories }; }, []);
  const [v, setV] = useState(() => ({ name: '', description: '', categoryId: '', subcategoryId: '', universityIds: [], locationText: '', phone: '', whatsapp: '', profileImageUrl: null, coverImageUrl: null, ...initial }));
  const [errs, setErrs] = useState({}); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setV((x) => ({ ...x, [k]: e.target.value, ...(k === 'categoryId' ? { subcategoryId: '' } : {}) })); setErrs((x) => ({ ...x, [k]: '' })); };
  const cat = meta.data?.categories.find((c) => c.id === v.categoryId);
  const toggleUni = (id) => setV((x) => ({ ...x, universityIds: x.universityIds.includes(id) ? x.universityIds.filter((i) => i !== id) : [...x.universityIds, id] }));

  const submit = async (e) => {
    e.preventDefault();
    const er = { name: v.name.trim().length < 2 ? 'Enter your business name' : '', categoryId: v.categoryId ? '' : 'Choose a category', locationText: validators.required(v.locationText, 'Location'),
      universityIds: v.universityIds.length ? '' : 'Choose at least one university', phone: v.phone ? validators.phone(v.phone) : '', whatsapp: v.whatsapp ? validators.phone(v.whatsapp) : '', contact: v.phone || v.whatsapp ? '' : 'Add a phone or WhatsApp number' };
    setErrs(er); setError('');
    if (Object.values(er).some(Boolean)) return;
    setBusy(true);
    try { await onSubmit({ name: v.name.trim(), description: v.description, categoryId: v.categoryId, subcategoryId: v.subcategoryId || null, universityIds: v.universityIds, locationText: v.locationText.trim(), phone: v.phone || '', whatsapp: v.whatsapp || '', profileImageUrl: v.profileImageUrl, coverImageUrl: v.coverImageUrl }); }
    catch (ex) { setError(ex.message); setErrs((x) => ({ ...x, ...ex.fieldErrors })); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} noValidate className="stack">
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="card pad">
        <h3>About your business</h3>
        <Field label="Business name" value={v.name} onChange={set('name')} error={errs.name} maxLength={80} />
        <Field as="textarea" label="Description" value={v.description} onChange={set('description')} maxLength={2000} hint="What you offer, what makes you different, how customers can expect to work with you." />
        <div className="form-grid">
          <Field as="select" label="Category" value={v.categoryId} onChange={set('categoryId')} error={errs.categoryId}><option value="">Choose…</option>{meta.data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Field>
          <Field as="select" label="Subcategory" value={v.subcategoryId || ''} onChange={set('subcategoryId')} disabled={!cat?.subcategories.length}><option value="">None</option>{cat?.subcategories.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Field>
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: '0 0 16px' }}><legend className="label" style={{ fontWeight: 700, marginBottom: 6 }}>Universities you serve</legend>
          <div className="row">{meta.data?.universities.map((u) => <label key={u.id} className="check chip"><input type="checkbox" checked={v.universityIds.includes(u.id)} onChange={() => toggleUni(u.id)} />{u.name}</label>)}</div>
          {errs.universityIds && <div className="error-text" role="alert">{errs.universityIds}</div>}</fieldset>
        <Field label="Location or operating area" value={v.locationText} onChange={set('locationText')} error={errs.locationText} placeholder="e.g. Hostel Row, near Main Gate" />
      </div>
      <div className="card pad">
        <h3>Contact</h3><p className="muted small">Customers reach you by WhatsApp or phone. Your customers’ numbers are never shown publicly.</p>
        <div className="form-grid"><Field label="Phone" type="tel" value={v.phone} onChange={set('phone')} error={errs.phone} /><Field label="WhatsApp" type="tel" value={v.whatsapp} onChange={set('whatsapp')} error={errs.whatsapp} /></div>
        {errs.contact && <div className="error-text" role="alert">{errs.contact}</div>}
      </div>
      <div className="card pad"><h3>Images</h3><UploadField label="Profile image" kind="profile" value={v.profileImageUrl} onChange={(u) => setV({ ...v, profileImageUrl: u })} /><UploadField label="Cover image (optional)" kind="cover" value={v.coverImageUrl} onChange={(u) => setV({ ...v, coverImageUrl: u })} /></div>
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
    </form>
  );
}

export default function Onboarding() {
  const nav = useNavigate(); const { refresh } = useAuth();
  return (
    <>
      <Header />
      <div className="container section" style={{ maxWidth: 780 }}>
        <p className="eyebrow">Sell on QejaniLink</p><h1 style={{ fontSize: '2.4rem' }}>Set up your business</h1>
        <p className="muted">Free to join. After this you can add services and products, each with its own booking, request or order flow.</p>
        <BusinessForm submitLabel="Create my business" onSubmit={async (b) => { await businessApi.create(b); await refresh(); nav('/dashboard', { replace: true }); }} />
      </div>
    </>
  );
}
