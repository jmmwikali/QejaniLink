import { useCallback, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';

const KEY = 'ql_campus';
const read = () => { try { return window.localStorage.getItem(KEY) || ''; } catch (_) { return ''; } };

/**
 * The campus the visitor is browsing for. Defaults to their profile university when signed in, remembers an explicit
 * choice on this device, and 'none' means they deliberately picked "All campuses". Preference only; never sent anywhere except as the existing universityId filter.
 */
export function useCampus() {
  const { user } = useAuth();
  const [stored, setStored] = useState(read);
  const value = stored === 'none' ? '' : (stored || user?.universityId || '');
  const set = useCallback((id) => { const v = id || 'none'; setStored(v); try { window.localStorage.setItem(KEY, v); } catch (_) { /* private mode: keep it in memory */ } }, []);
  return [value, set];
}
