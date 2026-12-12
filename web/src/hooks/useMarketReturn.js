import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const AUTH_PAGES = ['/login', '/register', '/forgot-password', '/reset-password'];
const key = (userId) => `ql_market:${userId}`;

/** Where the Market side of the mode switch should lead: the last marketplace page this user was on in this tab. */
export function lastMarketPath(userId) {
  try { return sessionStorage.getItem(key(userId)) || '/'; } catch (_) { return '/'; }
}

export function useRememberMarketPath() {
  const { pathname, search } = useLocation(); const { user } = useAuth();
  useEffect(() => {
    if (!user || user.role === 'CUSTOMER' || AUTH_PAGES.includes(pathname)) return;
    try { sessionStorage.setItem(key(user.id), pathname + search); } catch (_) { /* convenience only */ }
  }, [user, pathname, search]);
}
