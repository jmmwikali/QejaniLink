import React, { useCallback, useEffect, useRef, useState } from 'react';
import { IconChevronL, IconChevronR } from './Icons';

/** Horizontal scroll-snap shelf (swipe on phones, arrow buttons on desktop). */
export default function Rail({ children, label }) {
  const ref = useRef(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const update = useCallback(() => {
    const el = ref.current; if (!el) return;
    setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
  }, []);
  useEffect(() => {
    update();
    const el = ref.current; if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(update); ro.observe(el); return () => ro.disconnect();
  }, [update, children]);
  const go = (dir) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: 'smooth' });
  return (
    <div className="rail-wrap">
      <div className="rail" ref={ref} onScroll={update} role="list" aria-label={label} tabIndex={-1}>
        {React.Children.map(children, (c) => <div className="rail-item" role="listitem">{c}</div>)}
      </div>
      {!(edge.start && edge.end) && (
        <div className="rail-btns">
          <button type="button" className="btn btn-sm icon-btn" onClick={() => go(-1)} disabled={edge.start} aria-label={`Scroll ${label || 'shelf'} back`}><IconChevronL width={18} height={18} /></button>
          <button type="button" className="btn btn-sm icon-btn" onClick={() => go(1)} disabled={edge.end} aria-label={`Scroll ${label || 'shelf'} forward`}><IconChevronR width={18} height={18} /></button>
        </div>
      )}
    </div>
  );
}
