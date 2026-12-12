import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useSaved } from '../../contexts/SavedContext';
import { savedApi } from '../../services/endpoints';
import { useToast } from '../../contexts/ToastContext';
import { IconHeart } from './Icons';

/** Shared save/unsave behaviour (auth redirect, API calls, toasts) for both the full button and the card heart. */
function useSave(kind, id, initial) {
  const { user } = useAuth(); const nav = useNavigate(); const toast = useToast(); const ctx = useSaved();
  const [local, setLocal] = useState(!!initial); const [busy, setBusy] = useState(false); const [pop, setPop] = useState(false);
  const known = ctx ? ctx.get(kind, id) : undefined;
  const saved = known !== undefined ? known : local;
  const toggle = async (e) => {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    if (!user) return nav('/login', { state: { from: window.location.pathname + window.location.search } });
    setBusy(true);
    try {
      const fn = kind === 'business' ? (saved ? savedApi.unsaveBusiness : savedApi.saveBusiness) : (saved ? savedApi.unsaveListing : savedApi.saveListing);
      await fn(id); setLocal(!saved); setPop(true); ctx?.set(kind, id, !saved); toast(saved ? 'Removed from saved' : 'Saved');
    } catch (err) { toast(err.message, 'error'); } finally { setBusy(false); }
  };
  return { saved, busy, toggle, pop };
}

/** Full-size button used on detail pages. Same props and behaviour as before. */
export default function SaveButton({ kind, id, initial }) {
  const { saved, busy, toggle, pop } = useSave(kind, id, initial);
  return (
    <button className={`btn btn-sm save-btn ${saved ? 'is-saved' : ''} ${pop ? 'pop' : ''}`} onClick={toggle} disabled={busy} aria-pressed={saved}>
      <IconHeart className="heart" width={18} height={18} fill={saved ? 'currentColor' : 'none'} />{saved ? 'Saved' : 'Save'}
    </button>
  );
}

/** Round heart for image corners on cards. Sits outside the card link so it never navigates. */
export function SaveHeart({ kind, id, initial, label }) {
  const { saved, busy, toggle, pop } = useSave(kind, id, initial);
  return (
    <button type="button" className={`save-heart ${saved ? 'is-saved' : ''} ${pop ? 'pop' : ''}`} onClick={toggle} disabled={busy} aria-pressed={saved} aria-label={saved ? `Remove ${label} from saved` : `Save ${label}`}>
      <IconHeart className="heart" width={20} height={20} fill={saved ? 'currentColor' : 'none'} />
    </button>
  );
}
