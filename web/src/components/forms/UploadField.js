import React, { useRef, useState } from 'react';
import { api } from '../../services/api';
import { Img } from '../common/ui';

const OK = ['image/jpeg', 'image/png', 'image/webp'];
/** Uploads a single image through the API (which validates it again) and reports the stored URL. */
export default function UploadField({ label, kind, value, onChange, hint = 'JPG, PNG or WebP, up to 4MB, at least 100×100px.' }) {
  const input = useRef(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const pick = async (e) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    if (!OK.includes(file.type)) { setErr('Choose a JPG, PNG or WebP image'); return; }
    if (file.size > 4 * 1024 * 1024) { setErr('That image is larger than 4MB'); return; }
    setBusy(true); setErr('');
    try { const r = await api.upload(file, kind); onChange(r.url); } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="upload-box">
        <div className="preview"><Img src={value} alt="" label="＋" /></div>
        <div>
          <input ref={input} type="file" accept={OK.join(',')} onChange={pick} className="sr-only" aria-label={label} />
          <div className="row">
            <button type="button" className="btn btn-sm" onClick={() => input.current.click()} disabled={busy}>{busy ? 'Uploading…' : value ? 'Replace' : 'Upload'}</button>
            {value && <button type="button" className="btn btn-sm btn-ghost" onClick={() => onChange(null)}>Remove</button>}
          </div>
          <div className="hint">{hint}</div>
        </div>
      </div>
      {err && <div className="error-text" role="alert">{err}</div>}
    </div>
  );
}
