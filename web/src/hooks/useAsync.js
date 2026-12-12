import { useCallback, useEffect, useRef, useState } from 'react';

/** Runs an async loader on mount / when deps change. Returns { data, loading, error, reload, setData }. */
export function useAsync(loader, deps = [], { enabled = true } = {}) {
  const [state, setState] = useState({ data: null, loading: enabled, error: null });
  const alive = useRef(true);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const run = useCallback(async (silent = false) => {
    if (!silent) setState((s) => ({ ...s, loading: true, error: null }));
    try { const data = await loaderRef.current(); if (alive.current) setState({ data, loading: false, error: null }); }
    catch (error) { if (alive.current) setState((s) => ({ data: silent ? s.data : null, loading: false, error })); }
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (enabled) run(); else setState({ data: null, loading: false, error: null }); }, [enabled, run, ...deps]);
  return { ...state, reload: () => run(true), refetch: () => run(false), setData: (data) => setState((s) => ({ ...s, data })) };
}
