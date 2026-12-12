import React from 'react';
import { Outlet } from 'react-router-dom';
import DashboardLayout from '../../layouts/DashboardLayout';
import { AdminBar, AdminSidebar } from '../../components/navigation/AdminNav';
import { useAuth } from '../../contexts/AuthContext';

const link = (perm, label) => ({ to: `/admin/${perm}`, label, perm });
const GROUPS = [
  { name: 'Marketplace', links: [link('businesses', 'Businesses'), link('listings', 'Listings'), link('users', 'Users')] },
  { name: 'Trust and safety', links: [link('reports', 'Reports & reviews'), link('audit', 'Audit log')] },
  { name: 'Storefront', links: [link('homepage', 'Homepage'), link('promotions', 'Promotions'), link('categories', 'Categories'), link('universities', 'Universities')] },
];

export default function AdminShell() {
  const { can } = useAuth();
  const groups = GROUPS.map((g) => ({ ...g, links: g.links.filter((l) => can(l.perm)) })).filter((g) => g.links.length);
  return (
    <DashboardLayout mode="admin" sidebar={<AdminSidebar groups={groups} />} mobileNav={<AdminBar groups={groups} />}>
      <Outlet />
    </DashboardLayout>
  );
}
