import React, { useState } from 'react';
import Field from '../forms/Field';
import { reportApi } from '../../services/endpoints';
import { useToast } from '../../contexts/ToastContext';

const REASONS = ['Did not show up / no response', 'Not as described', 'Rude or unsafe behaviour', 'Suspected scam or fraud', 'Inappropriate content', 'Other'];
/** Support / complaint mechanism. target = { type, id } or null for a general support request. */
export default function ReportForm({ target, interactionId, onDone }) {
  const [reason, setReason] = useState(REASONS[0]); const [details, setDetails] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const toast = useToast();
  const send = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await reportApi.create({ targetType: target?.type || 'OTHER', targetId: target?.id || null, interactionId: interactionId || null, reason, details }); toast('Report received. Our team will review it.'); onDone?.(); }
    catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={send}>
      <Field as="select" label="What’s the problem?" value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map((r) => <option key={r}>{r}</option>)}</Field>
      <Field as="textarea" label="Tell us more" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={2000} placeholder="What happened, and when?" />
      {err && <div className="form-error" role="alert">{err}</div>}
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send report'}</button>
    </form>
  );
}
