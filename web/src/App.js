import React, { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import PublicLayout from './layouts/PublicLayout';
import ProtectedRoute from './components/common/ProtectedRoute';
import { ErrorBoundary, Loading } from './components/common/ui';
import Home from './pages/public/Home';
import Explore from './pages/public/Explore';
import BusinessProfile from './pages/public/BusinessProfile';
import ListingDetail from './pages/public/ListingDetail';
import NotFound from './pages/public/NotFound';
import { ForgotPassword, Login, Register, ResetPassword } from './pages/auth/AuthPages';
import { Activity, ActivityDetail, Help, Notifications, Profile, Saved } from './pages/customer/CustomerPages';

// Dashboards are code-split so shoppers never download business/admin code.
const BusinessShell = lazy(() => import('./pages/business/BusinessShell'));
const Onboarding = lazy(() => import('./pages/business/Onboarding'));
const Overview = lazy(() => import('./pages/business/Overview'));
const Interactions = lazy(() => import('./pages/business/Interactions').then((m) => ({ default: m.InteractionList })));
const BizInteraction = lazy(() => import('./pages/business/Interactions').then((m) => ({ default: m.BusinessInteractionDetail })));
const Listings = lazy(() => import('./pages/business/Listings').then((m) => ({ default: m.ListingsManager })));
const ListingEditor = lazy(() => import('./pages/business/Listings').then((m) => ({ default: m.ListingEditor })));
const Settings = lazy(() => import('./pages/business/Settings'));
const AdminShell = lazy(() => import('./pages/admin/AdminShell'));
const A = (name) => lazy(() => import('./pages/admin/AdminPages').then((m) => ({ default: m[name] })));
const AdminOverview = A('AdminOverview'); const AdminUsers = A('AdminUsers'); const AdminBusinesses = A('AdminBusinesses'); const AdminListings = A('AdminListings');
const AdminCategories = A('AdminCategories'); const AdminUniversities = A('AdminUniversities'); const AdminReports = A('AdminReports'); const AdminPromotions = A('AdminPromotions');
const AdminHomepage = A('AdminHomepage'); const AdminAudit = A('AdminAudit');

export default function App() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<Home />} />
            <Route path="explore" element={<Explore />} />
            <Route path="b/:slug" element={<BusinessProfile />} />
            <Route path="listings/:id" element={<ListingDetail />} />
            <Route path="login" element={<Login />} /><Route path="register" element={<Register />} />
            <Route path="forgot-password" element={<ForgotPassword />} /><Route path="reset-password" element={<ResetPassword />} />
            <Route path="help" element={<Help />} />
            <Route path="activity" element={<ProtectedRoute><Activity /></ProtectedRoute>} />
            <Route path="activity/:id" element={<ProtectedRoute><ActivityDetail /></ProtectedRoute>} />
            <Route path="saved" element={<ProtectedRoute><Saved /></ProtectedRoute>} />
            <Route path="profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
            <Route path="notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="dashboard/new" element={<ProtectedRoute><Onboarding /></ProtectedRoute>} />
          <Route path="dashboard" element={<ProtectedRoute roles={['BUSINESS_OWNER', 'ADMIN']}><BusinessShell /></ProtectedRoute>}>
            <Route index element={<Overview />} />
            <Route path="listings" element={<Listings />} /><Route path="listings/new" element={<ListingEditor />} /><Route path="listings/:id" element={<ListingEditor />} />
            <Route path="interactions/:id" element={<BizInteraction />} />
            <Route path="settings" element={<Settings />} />
            <Route path=":section" element={<Interactions />} />
          </Route>
          <Route path="admin" element={<ProtectedRoute roles={['ADMIN']}><AdminShell /></ProtectedRoute>}>
            <Route index element={<AdminOverview />} />
            <Route path="users" element={<ProtectedRoute permission="users"><AdminUsers /></ProtectedRoute>} />
            <Route path="businesses" element={<ProtectedRoute permission="businesses"><AdminBusinesses /></ProtectedRoute>} />
            <Route path="listings" element={<ProtectedRoute permission="listings"><AdminListings /></ProtectedRoute>} />
            <Route path="categories" element={<ProtectedRoute permission="categories"><AdminCategories /></ProtectedRoute>} />
            <Route path="universities" element={<ProtectedRoute permission="universities"><AdminUniversities /></ProtectedRoute>} />
            <Route path="reports" element={<ProtectedRoute permission="reports"><AdminReports /></ProtectedRoute>} />
            <Route path="promotions" element={<ProtectedRoute permission="promotions"><AdminPromotions /></ProtectedRoute>} />
            <Route path="homepage" element={<ProtectedRoute permission="homepage"><AdminHomepage /></ProtectedRoute>} />
            <Route path="audit" element={<ProtectedRoute permission="audit"><AdminAudit /></ProtectedRoute>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
