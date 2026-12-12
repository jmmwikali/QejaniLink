import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Loading } from './ui';

/** Frontend route guard for UX only. Every permission is enforced again by the backend. */
export default function ProtectedRoute({ children, roles, permission }) {
  const { user, loading, can } = useAuth();
  const loc = useLocation();
  if (loading) return <Loading label="Checking your session" />;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  if (permission && !can(permission)) return <Navigate to="/admin" replace />;
  return children;
}
