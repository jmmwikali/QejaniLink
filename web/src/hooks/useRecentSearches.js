import { useCallback, useState } from 'react';

const KEY = 'ql_recent_searches'; const MAX = 6;
const read = () => { try { const v = JSON.parse(window.localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter((s) => typeof s === 'string').slice(0, MAX) : []; } catch (_) { return []; } };
const write = (list) => { try { window.localStorage.setItem(KEY, JSON.stringify(list)); } catch (_) { /* ignore */ } };

/** The visitor's own recent search terms on this device. Only terms that returned results are remembered. */
export function useRecentSearches() {
  const [list, setList] = useState(read);
  const add = useCallback((term) => {
    const t = String(term || '').trim(); if (t.length < 2) return;
    setList((prev) => { const next = [t, ...prev.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, MAX); write(next); return next; });
  }, []);
  const clear = useCallback(() => { write([]); setList([]); }, []);
  return [list, add, clear];
}
