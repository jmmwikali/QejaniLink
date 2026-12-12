import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Avatar } from '../common/ui';
import { IconBag, IconGrid, IconInbox, IconSliders } from '../common/Icons';

const Count = ({ n }) => (n ? <span className="nav-count">{n > 99 ? '99+' : n}<span className="sr-only"> waiting for your reply</span></span> : null);

/** Desktop: the "counter", a dark panel with every queue listed. */
export function BusinessSidebar({ business, queues }) {
  return (
    <aside className="biz-side">
      <nav className="biz-counter" aria-label="Business sections">
        <div className="biz-who"><Avatar src={business.profileImageUrl} name={business.name} /><strong>{business.name}</strong></div>
        <NavLink to="/dashboard" end><IconGrid />Overview</NavLink>
        <NavLink to="/dashboard/listings"><IconBag />Listings</NavLink>
        {queues.length > 0 && (
          <div className="biz-group" role="group" aria-label="Inbox">
            <span className="biz-group-name">Inbox</span>
            {queues.map((q) => <NavLink key={q.to} to={q.to}>{q.label}<Count n={q.pending} /></NavLink>)}
          </div>
        )}
        <NavLink to="/dashboard/settings"><IconSliders />Settings</NavLink>
        <Link to={`/b/${business.slug}`} className="biz-public">View public profile</Link>
      </nav>
    </aside>
  );
}

/** Mobile: a floating dock. With more than one kind of queue, "Inbox" opens a tray above it. */
export function BusinessDock({ queues }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { setOpen(false); ref.current.querySelector('button')?.focus(); } };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const single = queues.length === 1 ? queues[0] : null;
  const inInbox = pathname.startsWith('/dashboard/interactions/') || queues.some((q) => pathname === q.to);
  const total = queues.reduce((s, q) => s + q.pending, 0);
  const slot = (Icon, label, n) => <><span className="dock-ico"><Icon /><Count n={n} /></span><span>{label}</span></>;

  return (
    <nav className="dock" aria-label="Business sections" ref={ref}>
      {open && (
        <div className="dock-tray" id="dock-tray">
          {queues.map((q) => <NavLink key={q.to} to={q.to} onClick={() => setOpen(false)}>{q.label}<Count n={q.pending} /></NavLink>)}
        </div>
      )}
      <NavLink to="/dashboard" end>{slot(IconGrid, 'Overview')}</NavLink>
      {single && <NavLink to={single.to} className={inInbox ? 'active' : ''}>{slot(IconInbox, single.short, single.pending)}</NavLink>}
      {queues.length > 1 && (
        <button type="button" className={inInbox || open ? 'active' : ''} aria-expanded={open} aria-controls={open ? 'dock-tray' : undefined} onClick={() => setOpen((o) => !o)}>{slot(IconInbox, 'Inbox', total)}</button>
      )}
      <NavLink to="/dashboard/listings">{slot(IconBag, 'Listings')}</NavLink>
      <NavLink to="/dashboard/settings">{slot(IconSliders, 'Settings')}</NavLink>
    </nav>
  );
}
