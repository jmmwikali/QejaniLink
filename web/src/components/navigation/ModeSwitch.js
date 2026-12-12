import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { lastMarketPath } from '../../hooks/useMarketReturn';

/** Marketplace <-> dashboard switch. It sits in the same header spot in both modes. Renders nothing for other roles. */
export default function ModeSwitch({ mode }) {
  const { user, isOwner, isAdmin } = useAuth();
  const { pathname, search } = useLocation();
  if (!isOwner && !isAdmin) return null;
  const inMarket = mode === 'market';
  return (
    <nav className="mode-switch" aria-label="Switch between marketplace and dashboard">
      <Link to={inMarket ? pathname + search : lastMarketPath(user.id)} className={inMarket ? 'on' : ''} aria-current={inMarket ? 'true' : undefined}>Market</Link>
      <Link to={isAdmin ? '/admin' : '/dashboard'} className={inMarket ? '' : 'on'} aria-current={inMarket ? undefined : 'true'}>{isAdmin ? 'Admin' : 'Business'}</Link>
    </nav>
  );
}
