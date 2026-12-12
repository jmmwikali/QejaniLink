import { useEffect, useState } from 'react';
import { notificationApi } from '../services/endpoints';
/** Polls the unread notification count (every 45s while the tab is visible). Push notifications can replace this later. */
export function useUnread(enabled) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!enabled) { setN(0); return undefined; }
    let stop = false;
    const tick = () => { if (document.visibilityState === 'visible') notificationApi.unread().then((d) => !stop && setN(d.unread)).catch(() => {}); };
    tick(); const id = setInterval(tick, 45000);
    document.addEventListener('visibilitychange', tick);
    return () => { stop = true; clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [enabled]);
  return [n, setN];
}
