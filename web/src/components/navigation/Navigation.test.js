import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ModeSwitch from './ModeSwitch';
import { BusinessDock } from './BusinessNav';

let mockAuth;
jest.mock('../../contexts/AuthContext', () => ({ useAuth: () => mockAuth }));

const show = (ui, path = '/') => render(<MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{ui}</MemoryRouter>);
afterEach(() => sessionStorage.clear());

test('customers and visitors get no mode switch', () => {
  mockAuth = { user: { id: 'c' }, isOwner: false, isAdmin: false };
  show(<ModeSwitch mode="market" />);
  expect(screen.queryByRole('navigation')).toBeNull();
});

test('owner switches between dashboard and the last marketplace page', () => {
  mockAuth = { user: { id: 'o' }, isOwner: true, isAdmin: false };
  sessionStorage.setItem('ql_market:o', '/explore?q=nails');
  show(<ModeSwitch mode="business" />, '/dashboard/listings');
  expect(screen.getByRole('link', { name: 'Market' }).getAttribute('href')).toBe('/explore?q=nails');
  expect(screen.getByRole('link', { name: 'Business' }).getAttribute('href')).toBe('/dashboard');
});

test('admin switch points at the admin overview', () => {
  mockAuth = { user: { id: 'a' }, isOwner: false, isAdmin: true };
  show(<ModeSwitch mode="market" />);
  expect(screen.getByRole('link', { name: 'Admin' }).getAttribute('href')).toBe('/admin');
});

test('dock groups several queues into an inbox tray', () => {
  const queues = [{ to: '/dashboard/appointments', label: 'Appointments', short: 'Bookings', pending: 2 }, { to: '/dashboard/orders', label: 'Orders', short: 'Orders', pending: 1 }];
  show(<BusinessDock queues={queues} />, '/dashboard');
  fireEvent.click(screen.getByRole('button', { name: /Inbox/ }));
  expect(screen.getByRole('link', { name: /Appointments/ })).toBeTruthy();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('link', { name: /Appointments/ })).toBeNull();
});

test('dock links straight to a single queue', () => {
  show(<BusinessDock queues={[{ to: '/dashboard/orders', label: 'Orders', short: 'Orders', pending: 0 }]} />, '/dashboard');
  expect(screen.getByRole('link', { name: 'Orders' }).getAttribute('href')).toBe('/dashboard/orders');
  expect(screen.queryByRole('button')).toBeNull();
});
