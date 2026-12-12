import React, { useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import Header from '../components/navigation/Header';
import TabBar from '../components/navigation/TabBar';
import Logo from '../components/common/Logo';
import { useAuth } from '../contexts/AuthContext';
import { useRememberMarketPath } from '../hooks/useMarketReturn';

export default function PublicLayout() {
  const { pathname } = useLocation(); const { user } = useAuth();
  useRememberMarketPath();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <Header />
      <main id="main" className="has-tabbar"><div key={pathname} className="page"><Outlet /></div></main>
      <footer className="footer has-tabbar">
        <div className="container footer-inner">
          <div><Logo /><p className="small muted" style={{ margin: '8px 0 0' }}>Your campus. Your people. Your marketplace.</p></div>
          <nav className="footer-links" aria-label="Footer"><Link to="/explore">Explore</Link><Link to="/help">Help & support</Link><Link to={user ? (user.role === 'BUSINESS_OWNER' ? '/dashboard' : '/dashboard/new') : '/register'}>Sell on QejaniLink</Link></nav>
        </div>
      </footer>
      <TabBar />
    </>
  );
}
