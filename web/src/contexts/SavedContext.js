import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { savedApi } from '../services/endpoints';

/**
 * Lets browse cards show an accurate heart without any backend change: card payloads carry no `saved` flag,
 * so the signed-in user's existing /saved list is read once and kept in sync as hearts are toggled anywhere.
 * Map values: true = saved, false = known unsaved. Missing = unknown (callers fall back to their own initial value).
 */
const SavedContext = createContext(null);
export const useSaved = () => useContext(SavedContext);
const k = (kind, id) => `${kind}:${id}`;

export function SavedProvider({ children }) {
  const { user } = useAuth();
  const uid = user?.id;
  const [map, setMap] = useState({});
  useEffect(() => {
    let alive = true;
    if (!uid) { setMap({}); return undefined; }
    savedApi.list().then((d) => {
      if (!alive) return;
      const next = {};
      d.businesses.forEach((b) => { next[k('business', b.id)] = true; });
      d.listings.forEach((l) => { next[k('listing', l.id)] = true; });
      setMap((prev) => ({ ...next, ...prev }));
    }).catch(() => {});
    return () => { alive = false; };
  }, [uid]);
  const get = useCallback((kind, id) => map[k(kind, id)], [map]);
  const set = useCallback((kind, id, value) => setMap((m) => ({ ...m, [k(kind, id)]: value })), []);
  const value = useMemo(() => ({ get, set }), [get, set]);
  return <SavedContext.Provider value={value}>{children}</SavedContext.Provider>;
}
