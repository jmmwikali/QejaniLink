import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import Logo from '../common/Logo';
import ModeSwitch from './ModeSwitch';
import { IconBell, IconSearch, IconUser } from '../common/Icons';
import { useAuth } from '../../contexts/AuthContext';
import { useUnread } from '../../hooks/useUnread';

export default function Header({ mode = 'market' }) {
  const { user, logout, isAdmin, isOwner } = useAuth();
  const nav = useNavigate(); const { pathname } = useLocation();
  const [open, setOpen] = useState(false); const [q, setQ] = useState('');
  const [unread] = useUnread(!!user);
  const ref = useRef(null);
  useEffect(() => { const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);
  useEffect(() => { setOpen(false); }, [pathname]);
  const submit = (e) => { e.preventDefault(); nav(`/explore${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`); setQ(''); };

  const market = mode === 'market';

  return (
    <header className={`site-header ${isOwner || isAdmin ? 'has-switch' : ''}`}>
      <div className="container inner">
        <Logo />
        {market && (<>
          <nav className="nav-links" aria-label="Main">
            <NavLink to="/" end>Discover</NavLink><NavLink to="/explore">Explore</NavLink>
            {user && <NavLink to="/activity">My activity</NavLink>}{user && <NavLink to="/saved">Saved</NavLink>}
          </nav>
          <form className="header-search" onSubmit={submit} role="search">
            <IconSearch width={18} height={18} />
            <input className="input" type="search" placeholder="Search nails, laundry, sneakers…" aria-label="Search QejaniLink" value={q} onChange={(e) => setQ(e.target.value)} />
          </form>
        </>)}
        <div className="header-actions">
          {market && <Link to="/explore" className="btn btn-ghost icon-btn search-link" aria-label="Search QejaniLink"><IconSearch /></Link>}
          <ModeSwitch mode={mode} />
          {user ? (
            <>
              <Link to="/notifications" className="btn btn-ghost icon-btn" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}><IconBell />{unread > 0 && <span className="badge-dot">{unread > 9 ? '9+' : unread}</span>}</Link>
              <div className="menu-wrap" ref={ref}>
                <button className="btn icon-btn" aria-haspopup="menu" aria-expanded={open} aria-label="Account menu" onClick={() => setOpen((o) => !o)}><IconUser /></button>
                {open && (
                  <div className="menu" role="menu" onClick={() => setOpen(false)}>
                    <div className="menu-head"><strong>{user.fullName}</strong><div className="small muted">{user.email}</div></div>
                    {isAdmin && <Link role="menuitem" to="/admin">Admin dashboard</Link>}
                    {(isOwner || !isAdmin) && <Link role="menuitem" to={isOwner ? '/dashboard' : '/dashboard/new'}>{isOwner ? 'My business' : 'Sell on QejaniLink'}</Link>}
                    <Link role="menuitem" to="/profile">Profile & settings</Link><Link role="menuitem" to="/help">Help & support</Link>
                    <button role="menuitem" onClick={async () => { await logout(); nav('/'); }}>Sign out</button>
                  </div>
                )}
              </div>
            </>
          ) : (<><Link to="/login" className="btn btn-ghost btn-sm-mobile">Sign in</Link><Link to="/register" className="btn btn-primary btn-sm-mobile">Join</Link></>)}
        </div>
      </div>
    </header>
  );
}
