import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../services/endpoints';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try { const d = await authApi.me(); setUser(d.user); } catch (_) { setUser(null); } finally { setLoading(false); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const value = useMemo(() => ({
    user, loading, refresh, setUser,
    isAdmin: user?.role === 'ADMIN', isOwner: user?.role === 'BUSINESS_OWNER',
    can: (perm) => user?.role === 'ADMIN' && (user.adminPermissions.includes('*') || user.adminPermissions.includes(perm)),
    login: async (b) => { const d = await authApi.login(b); setUser(d.user); return d.user; },
    register: async (b) => { const d = await authApi.register(b); setUser(d.user); return d.user; },
    logout: async () => { try { await authApi.logout(); } finally { setUser(null); } },
  }), [user, loading, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
