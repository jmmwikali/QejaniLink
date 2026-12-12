import React, { Suspense, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import Header from '../components/navigation/Header';
import { Loading } from '../components/common/ui';

/**
 * Frame shared by the two dashboards. Each brings its own navigation: `sidebar` (desktop) and `mobileNav`.
 * The inner Suspense keeps header and navigation on screen while a section's code loads.
 */
export default function DashboardLayout({ mode, sidebar, mobileNav, children }) {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <Header mode={mode} />
      <div className={`dash dash-${mode}`}>
        {sidebar}
        <main id="main" className="dash-main"><Suspense fallback={<Loading />}>{children}</Suspense></main>
      </div>
      {mobileNav}
    </>
  );
}
