import React from 'react';
import { Outlet } from 'react-router-dom';
import DashboardLayout from '../../layouts/DashboardLayout';
import { BusinessDock, BusinessSidebar } from '../../components/navigation/BusinessNav';
import { BusinessProvider, useBusiness } from '../../contexts/BusinessContext';
import { TYPE_PLURAL } from '../../utils/format';

const ORDER = ['APPOINTMENT', 'SERVICE_REQUEST', 'PRODUCT_ORDER'];
const SHORT = { APPOINTMENT: 'Bookings', SERVICE_REQUEST: 'Requests', PRODUCT_ORDER: 'Orders' };
const PATH = { APPOINTMENT: 'appointments', SERVICE_REQUEST: 'service-requests', PRODUCT_ORDER: 'orders' };
export const pathFor = (type) => PATH[type];
export const typeFor = (path) => ORDER.find((t) => PATH[t] === path);

function Inner() {
  const { business, businesses, dashboard, select } = useBusiness();
  // The dashboard shows only the interaction sections this business actually uses.
  const methods = ORDER.filter((m) => dashboard?.methods.includes(m));
  const pending = (t) => dashboard?.countsByType.filter((c) => c.type === t && c.status === 'PENDING_RESPONSE').reduce((s, c) => s + c.count, 0) || 0;
  const queues = methods.map((m) => ({ to: `/dashboard/${PATH[m]}`, label: TYPE_PLURAL[m], short: SHORT[m], pending: pending(m) }));
  return (
    <DashboardLayout mode="business" sidebar={<BusinessSidebar business={business} queues={queues} />} mobileNav={<BusinessDock queues={queues} />}>
      {businesses.length > 1 && <label className="field" style={{ maxWidth: 320 }}><span className="label">Business</span><select className="select" value={business.id} onChange={(e) => select(e.target.value)}>{businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
      <Outlet />
    </DashboardLayout>
  );
}
export default function BusinessShell() { return <BusinessProvider><Inner /></BusinessProvider>; }
