import React, { useCallback, useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import Sheet from '../common/Sheet';
import { IconChevronR, IconGrid } from '../common/Icons';

function Groups({ groups, onPick }) {
  return groups.map((g) => (
    <div className="admin-group" role="group" aria-label={g.name} key={g.name}>
      <span className="admin-group-name">{g.name}</span>
      <div className="admin-group-links">{g.links.map((l) => <NavLink key={l.to} to={l.to} onClick={onPick}>{l.label}</NavLink>)}</div>
    </div>
  ));
}

/** Desktop: a grouped index of every section the signed-in admin may open. */
export function AdminSidebar({ groups }) {
  return (
    <aside className="admin-side">
      <nav className="admin-index" aria-label="Administration sections">
        <NavLink to="/admin" end className="admin-home"><IconGrid />Overview</NavLink>
        <Groups groups={groups} />
      </nav>
    </aside>
  );
}

/** Mobile: Overview, plus a bar naming the current section that opens the full index. */
export function AdminBar({ groups }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => { setOpen(false); }, [pathname]);
  const group = groups.find((g) => g.links.some((l) => l.to === pathname));
  const current = group?.links.find((l) => l.to === pathname);
  return (
    <>
      <nav className="admin-bar" aria-label="Administration">
        <NavLink to="/admin" end className="admin-bar-home"><IconGrid /><span>Overview</span></NavLink>
        <button type="button" className="admin-bar-where" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
          <span><small>{group ? group.name : 'Administration'}</small><strong>{current ? current.label : 'All sections'}</strong></span>
          <IconChevronR />
        </button>
      </nav>
      {open && (
        <Sheet title="Administration" onClose={close}>
          <nav className="admin-sheet" aria-label="All administration sections">
            <NavLink to="/admin" end className="admin-home" onClick={close}><IconGrid />Overview</NavLink>
            <Groups groups={groups} onPick={close} />
          </nav>
        </Sheet>
      )}
    </>
  );
}
