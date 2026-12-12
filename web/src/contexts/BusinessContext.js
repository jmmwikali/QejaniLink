import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { businessApi } from '../services/endpoints';
import { Loading, ErrorState } from '../components/common/ui';
import { Navigate } from 'react-router-dom';
import Header from '../components/navigation/Header';

const Ctx = createContext(null);
export const useBusiness = () => useContext(Ctx);

/** Loads the signed-in user's businesses + the dashboard summary for the selected one. */
export function BusinessProvider({ children }) {
  const [state, setState] = useState({ loading: true, error: null, businesses: [], currentId: localStorage.getItem('ql_biz') || null, dashboard: null });
  const load = useCallback(async (id) => {
    try {
      const { businesses } = await businessApi.mine();
      const current = businesses.find((b) => b.id === (id || state.currentId)) || businesses[0] || null;
      const dashboard = current ? await businessApi.dashboard(current.id) : null;
      setState({ loading: false, error: null, businesses, currentId: current?.id || null, dashboard });
    } catch (error) { setState((s) => ({ ...s, loading: false, error })); }
  }, [state.currentId]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);

  const value = useMemo(() => ({
    ...state, business: state.businesses.find((b) => b.id === state.currentId) || null,
    reload: () => load(state.currentId),
    select: (id) => { try { localStorage.setItem('ql_biz', id); } catch (_) { /* UI preference only */ } setState((s) => ({ ...s, loading: true })); load(id); },
  }), [state, load]);

  if (state.loading && !state.businesses.length) return <><Header mode="business" /><Loading label="Loading your business" /></>;
  if (state.error) return <><Header mode="business" /><div className="container section"><ErrorState error={state.error} onRetry={() => load()} /></div></>;
  if (!state.businesses.length) return <Navigate to="/dashboard/new" replace />;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
