import React, { useEffect, useRef, useState } from 'react';
import { STATUS, initials } from '../../utils/format';
import { EmptyArt } from '../illustrations/Illustrations';

export const Spinner = ({ label = 'Loading' }) => <span className="spinner" role="status" aria-label={label} />;
export const Loading = ({ label = 'Loading…' }) => <div className="center-pad"><Spinner label={label} /></div>;
export const Skeleton = ({ h = 120, w = '100%', style }) => <div className="skeleton" style={{ height: h, width: w, ...style }} aria-hidden="true" />;
export const SkeletonGrid = ({ n = 8, h = 260 }) => <div className="grid">{Array.from({ length: n }, (_, i) => <Skeleton key={i} h={h} />)}</div>;

/** `art` (an illustration node) takes the place of the emoji `glyph` on customer-facing screens. */
export function EmptyState({ glyph = '🌱', art, title, children, action }) {
  return <div className="empty">{art ? <div className="empty-art-wrap">{art}</div> : <div className="glyph" aria-hidden="true">{glyph}</div>}<h3>{title}</h3>{children && <p className="muted">{children}</p>}{action}</div>;
}
export function ErrorState({ error, onRetry }) {
  return (
    <div className="empty" role="alert">
      <div className="empty-art-wrap"><EmptyArt variant="broken" size={110} /></div><h3>Couldn’t load this</h3>
      <p className="muted">{error?.message || 'Something went wrong.'}</p>
      {onRetry && <button className="btn" onClick={onRetry}>Try again</button>}
    </div>
  );
}
/** Renders loading / error / content for an useAsync result. */
export function Async({ state, children, skeleton, empty }) {
  if (state.loading && !state.data) return skeleton || <Loading />;
  if (state.error && !state.data) return <ErrorState error={state.error} onRetry={state.refetch} />;
  if (!state.data) return null;
  if (empty && empty(state.data)) return empty(state.data);
  return children(state.data);
}

export function StatusBadge({ status }) {
  const s = STATUS[status] || { label: status, tone: '' };
  return <span className={`badge ${s.tone}`}>{s.label}</span>;
}
export function Stars({ value = 0, count }) {
  const full = Math.round(value);
  return (
    <span className="row" style={{ gap: 6 }} aria-label={count !== undefined && !count ? 'No ratings yet' : `${Number(value).toFixed(1)} out of 5 stars`}>
      <span className="stars" aria-hidden="true">{[1, 2, 3, 4, 5].map((i) => <span key={i} className={i <= full ? '' : 'off'}>★</span>)}</span>
      {count !== undefined && <span className="small muted">{count ? `${Number(value).toFixed(1)} (${count})` : 'New'}</span>}
    </span>
  );
}
export function StarInput({ value, onChange }) {
  return (
    <div className="star-input" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((i) => <button type="button" key={i} role="radio" aria-checked={value === i} aria-label={`${i} star${i > 1 ? 's' : ''}`} className={i <= value ? 'on' : ''} onClick={() => onChange(i)}>★</button>)}
    </div>
  );
}
export function Img({ src, alt = '', label, ...rest }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  if (!src || bad) return <div className="placeholder-img" role={alt ? 'img' : undefined} aria-label={alt || undefined}>{initials(label || alt)}</div>;
  return <img src={src} alt={alt} loading="lazy" onError={() => setBad(true)} {...rest} />;
}
export function Avatar({ src, name, size }) {
  return <div className={`avatar ${size || ''}`}><Img src={src} alt="" label={name} /></div>;
}
export function Pagination({ pagination, onPage }) {
  if (!pagination || pagination.totalPages <= 1) return null;
  const { page, totalPages } = pagination;
  return (
    <nav className="pagination" aria-label="Pagination">
      <button className="btn btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>← Previous</button>
      <span className="small" aria-current="page">Page {page} of {totalPages}</span>
      <button className="btn btn-sm" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>Next →</button>
    </nav>
  );
}
export function Tabs({ tabs, value, onChange, label = 'Sections' }) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => <button key={t.value} role="tab" aria-selected={value === t.value} className={`tab ${value === t.value ? 'active' : ''}`} onClick={() => onChange(t.value)}>{t.label}{t.count !== undefined ? ` (${t.count})` : ''}</button>)}
    </div>
  );
}

export function Modal({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    ref.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="panel-title"><h3 style={{ margin: 0 }}>{title}</h3><button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">✕</button></div>
        {children}
      </div>
    </div>
  );
}
/** Confirmation dialog, optionally collecting a note (required when `noteRequired`). */
export function ConfirmDialog({ title, message, confirmLabel = 'Confirm', danger, withNote, noteLabel = 'Note', noteRequired, onConfirm, onClose }) {
  const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const go = async () => {
    if (withNote && noteRequired && !note.trim()) { setErr(`${noteLabel} is required`); return; }
    setBusy(true); setErr('');
    try { await onConfirm(note.trim() || undefined); onClose(); } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <Modal title={title} onClose={onClose}>
      {message && <p>{message}</p>}
      {withNote && <label className="field"><span className="label">{noteLabel}{noteRequired ? '' : ' (optional)'}</span><textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></label>}
      {err && <div className="form-error" role="alert">{err}</div>}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn btn-ghost" onClick={onClose} disabled={busy}>Not now</button>
        <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={go} disabled={busy}>{busy ? 'Working…' : confirmLabel}</button>
      </div>
    </Modal>
  );
}

export class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { console.error('UI error:', error); }
  render() {
    if (!this.state.error) return this.props.children;
    return <div className="container section"><EmptyState glyph="🧯" title="Something broke on this page" action={<button className="btn btn-primary" onClick={() => window.location.reload()}>Reload</button>}>The rest of the app is fine. Reloading usually fixes it.</EmptyState></div>;
  }
}
