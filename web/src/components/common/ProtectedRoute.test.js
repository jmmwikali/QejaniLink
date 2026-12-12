import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import * as AuthModule from '../../contexts/AuthContext';

const setUser = (user, loading = false) => jest.spyOn(AuthModule, 'useAuth').mockReturnValue({ user, loading, can: (p) => user?.role === 'ADMIN' && (user.adminPermissions.includes('*') || user.adminPermissions.includes(p)) });
const renderAt = (guard, path = '/secret') => render(
  <MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/secret" element={guard} /><Route path="/login" element={<div>login page</div>} /><Route path="/" element={<div>home page</div>} /><Route path="/admin" element={<div>admin home</div>} />
  </Routes></MemoryRouter>);
afterEach(() => jest.restoreAllMocks());

test('redirects anonymous visitors to login', () => { setUser(null); renderAt(<ProtectedRoute><div>secret</div></ProtectedRoute>); expect(screen.getByText('login page')).toBeInTheDocument(); });
test('shows a loading state while the session is checked (no flash of login)', () => { setUser(null, true); renderAt(<ProtectedRoute><div>secret</div></ProtectedRoute>); expect(screen.queryByText('login page')).not.toBeInTheDocument(); expect(screen.getByRole('status')).toBeInTheDocument(); });
test('renders content for signed-in users', () => { setUser({ role: 'CUSTOMER' }); renderAt(<ProtectedRoute><div>secret</div></ProtectedRoute>); expect(screen.getByText('secret')).toBeInTheDocument(); });
test('blocks customers from role-restricted routes', () => { setUser({ role: 'CUSTOMER' }); renderAt(<ProtectedRoute roles={['ADMIN']}><div>admin only</div></ProtectedRoute>); expect(screen.queryByText('admin only')).not.toBeInTheDocument(); expect(screen.getByText('home page')).toBeInTheDocument(); });
test('allows admins with the right permission and blocks those without', () => {
  setUser({ role: 'ADMIN', adminPermissions: ['reports'] });
  const { unmount } = renderAt(<ProtectedRoute roles={['ADMIN']} permission="reports"><div>reports</div></ProtectedRoute>); expect(screen.getByText('reports')).toBeInTheDocument(); unmount();
  renderAt(<ProtectedRoute roles={['ADMIN']} permission="users"><div>users</div></ProtectedRoute>); expect(screen.queryByText('users')).not.toBeInTheDocument(); expect(screen.getByText('admin home')).toBeInTheDocument();
});
