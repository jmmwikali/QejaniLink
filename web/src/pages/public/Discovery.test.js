import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from '../../contexts/AuthContext';
import { SavedProvider } from '../../contexts/SavedContext';
import { ToastProvider } from '../../contexts/ToastContext';
import Explore from './Explore';
import Home from './Home';
import { authApi, catalogApi, savedApi } from '../../services/endpoints';

jest.mock('../../services/endpoints', () => ({
  authApi: { me: jest.fn() },
  savedApi: { list: jest.fn() },
  promoApi: { click: jest.fn(() => Promise.resolve()) },
  catalogApi: { universities: jest.fn(), categories: jest.fn(), search: jest.fn(), home: jest.fn() },
}));

const Where = () => { const l = useLocation(); return <div data-testid="where">{l.pathname}{l.search}</div>; };
const at = (url, ui, path) => render(
  <MemoryRouter initialEntries={[url]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <ToastProvider><AuthProvider><SavedProvider><Routes><Route path={path} element={<>{ui}<Where /></>} /></Routes></SavedProvider></AuthProvider></ToastProvider>
  </MemoryRouter>
);
const listing = { id: 'l1', title: 'Box braids', listingType: 'SERVICE', interactionMethod: 'SERVICE_REQUEST', priceLabel: 'KES 2,500', categoryName: 'Hair & Braiding', business: { id: 'b1', name: 'Braid Bar', slug: 'braid-bar', verified: false, ratingAvg: 0, ratingCount: 0 } };
const cats = [{ id: 'c1', name: 'Hair & Braiding', kind: 'SERVICE', subcategories: [] }, { id: 'c2', name: 'Fashion & Thrift', kind: 'PRODUCT', subcategories: [] }];
const unis = [{ id: 'u1', name: 'University of Nairobi', shortName: 'UoN' }];

beforeEach(() => {
  jest.clearAllMocks(); window.localStorage.clear();
  authApi.me.mockRejectedValue(new Error('no session')); savedApi.list.mockResolvedValue({ businesses: [], listings: [] });
  catalogApi.universities.mockResolvedValue({ universities: unis }); catalogApi.categories.mockResolvedValue({ categories: cats });
  catalogApi.search.mockResolvedValue({ query: '', listings: { items: [listing], total: 1 }, businesses: { items: [], total: 0 }, promoted: [], suggestions: null, pagination: { page: 1, totalPages: 1 } });
});

test('Explore turns URL filters into removable chips, and removing one updates the search', async () => {
  at('/explore?type=SERVICE&minRating=4&categoryId=c1', <Explore />, '/explore');
  expect(await screen.findByText('Box braids')).toBeInTheDocument();
  const applied = screen.getByLabelText('Applied filters');
  expect(within(applied).getByRole('button', { name: 'Remove filter: Services' })).toBeInTheDocument();
  expect(within(applied).getByRole('button', { name: 'Remove filter: Hair & Braiding' })).toBeInTheDocument();
  await userEvent.click(within(applied).getByRole('button', { name: 'Remove filter: 4★ & up' }));
  expect(screen.getByTestId('where').textContent).not.toContain('minRating');
  expect(screen.getByTestId('where').textContent).toContain('type=SERVICE');
  expect(catalogApi.search).toHaveBeenLastCalledWith(expect.not.objectContaining({ minRating: expect.anything() }));
});

test('Explore category rail and filter sheet drive the same URL state', async () => {
  at('/explore', <Explore />, '/explore');
  await screen.findByText('Box braids');
  await userEvent.click(screen.getByRole('button', { name: /fashion & thrift/i }));
  expect(screen.getByTestId('where').textContent).toContain('categoryId=c2');
  await userEvent.click(screen.getByRole('button', { name: /filters/i }));
  const sheet = screen.getByRole('dialog', { name: 'Filters' });
  await userEvent.selectOptions(within(sheet).getByLabelText('Campus'), 'u1');
  expect(screen.getByTestId('where').textContent).toContain('universityId=u1');
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('Explore explains an empty result and offers a way out', async () => {
  catalogApi.search.mockResolvedValue({ query: 'zzz', listings: { items: [], total: 0 }, businesses: { items: [], total: 0 }, promoted: [], pagination: { page: 1, totalPages: 1 }, suggestions: { message: 'Nothing matched “zzz”. Try a broader word, or browse a category.', categories: [{ id: 'c1', name: 'Hair & Braiding' }] } });
  at('/explore?q=zzz&minRating=4', <Explore />, '/explore');
  expect(await screen.findByText('No matches yet')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Clear all filters' }));
  expect(screen.getByTestId('where').textContent).toBe('/explore');
});

test('Home only shows what the API returned, and shortcuts carry the chosen campus into Explore', async () => {
  window.localStorage.setItem('ql_campus', 'u1');
  catalogApi.home.mockResolvedValue({ announcements: [], categories: [{ id: 'c1', name: 'Hair & Braiding', kind: 'SERVICE' }], services: [listing], products: [], recentListings: [], recentBusinesses: [], featuredBusinesses: [], promotedListings: [] });
  at('/', <Home />, '/');
  expect(await screen.findByText('Services on campus')).toBeInTheDocument();
  expect(catalogApi.home).toHaveBeenCalledWith({ universityId: 'u1' });
  expect(screen.queryByText('Products to shop')).not.toBeInTheDocument();
  expect(screen.queryByText('Promoted picks')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: /top rated/i })).toHaveAttribute('href', expect.stringContaining('universityId=u1'));
  expect(screen.getByRole('link', { name: /top rated/i })).toHaveAttribute('href', expect.stringContaining('minRating=4'));
});

test('Home shows one clear empty state when the campus has nothing yet', async () => {
  catalogApi.home.mockResolvedValue({ announcements: [], categories: [], services: [], products: [], recentListings: [], recentBusinesses: [], featuredBusinesses: [], promotedListings: [] });
  at('/', <Home />, '/');
  expect(await screen.findByText('No businesses yet')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Be the first to sell' })).toHaveAttribute('href', '/register');
});
