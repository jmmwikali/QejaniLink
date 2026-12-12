import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../contexts/AuthContext';
import { SavedProvider } from '../../contexts/SavedContext';
import { ToastProvider } from '../../contexts/ToastContext';
import { BusinessCard, ListingCard } from './Cards';
import { categoryArtKey } from '../illustrations/Illustrations';
import { authApi, savedApi, promoApi } from '../../services/endpoints';

jest.mock('../../services/endpoints', () => ({
  authApi: { me: jest.fn() },
  savedApi: { list: jest.fn(), saveListing: jest.fn(), unsaveListing: jest.fn(), saveBusiness: jest.fn(), unsaveBusiness: jest.fn() },
  promoApi: { click: jest.fn(() => Promise.resolve()) },
}));

const listing = { id: 'l1', title: 'Gel nails', listingType: 'SERVICE', interactionMethod: 'APPOINTMENT', priceLabel: 'From KES 800', image: null, categoryName: 'Nails & Beauty',
  business: { id: 'b1', name: 'Nail Nook', slug: 'nail-nook', verified: true, ratingAvg: 4.6, ratingCount: 12 } };
const business = { id: 'b1', name: 'Nail Nook', slug: 'nail-nook', categoryName: 'Nails & Beauty', locationText: 'Gate B', ratingAvg: 0, ratingCount: 0, verificationStatus: 'UNVERIFIED' };
const user = { id: 'u1', fullName: 'Student', email: 's@x.test', role: 'CUSTOMER' };

const renderCards = (ui) => render(
  <MemoryRouter initialEntries={['/']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <ToastProvider><AuthProvider><SavedProvider>
      <Routes><Route path="/" element={ui} /><Route path="/login" element={<div>Login page</div>} /></Routes>
    </SavedProvider></AuthProvider></ToastProvider>
  </MemoryRouter>
);

beforeEach(() => { jest.clearAllMocks(); promoApi.click.mockResolvedValue({}); authApi.me.mockRejectedValue(new Error('no session')); savedApi.list.mockResolvedValue({ businesses: [], listings: [] }); });

test('category artwork is matched by name and falls back by kind', () => {
  expect(categoryArtKey('Hair & Braiding')).toBe('hair');
  expect(categoryArtKey('Nails & Beauty')).toBe('nails');
  expect(categoryArtKey('Beauty Products')).toBe('beauty');
  expect(categoryArtKey('Phone Accessories')).toBe('accessories');
  expect(categoryArtKey('Something new', 'PRODUCT')).toBe('bag');
  expect(categoryArtKey('Something new', 'SERVICE')).toBe('spark');
});

test('ListingCard shows price, business, verification and links to the listing', () => {
  renderCards(<ListingCard listing={listing} />);
  expect(screen.getByRole('link', { name: /gel nails/i })).toHaveAttribute('href', '/listings/l1');
  expect(screen.getByText('From KES 800')).toBeInTheDocument();
  expect(screen.getByText('Nail Nook')).toBeInTheDocument();
  expect(screen.getByText('Verified business')).toBeInTheDocument();
  expect(screen.getByText('Book a slot')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Gel nails' })).toBeInTheDocument(); // illustrated fallback when there is no photo
});

test('promoted listings stay labelled and still record the click', async () => {
  renderCards(<ListingCard listing={{ ...listing, promoted: true, promotedLabel: 'Promoted', promotionId: 'p1' }} />);
  expect(screen.getByText('Promoted')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('link', { name: /gel nails/i }));
  expect(promoApi.click).toHaveBeenCalledWith('p1');
});

test('BusinessCard handles a new business with no photos or ratings', () => {
  renderCards(<BusinessCard business={business} />);
  expect(screen.getByRole('link', { name: /nail nook/i })).toHaveAttribute('href', '/b/nail-nook');
  expect(screen.getByText('New')).toBeInTheDocument();
  expect(screen.queryByText('Verified business')).not.toBeInTheDocument();
});

test('a signed-out visitor tapping the heart is sent to sign in', async () => {
  renderCards(<ListingCard listing={listing} />);
  await userEvent.click(screen.getByRole('button', { name: 'Save Gel nails' }));
  expect(await screen.findByText('Login page')).toBeInTheDocument();
});

test('hearts reflect the saved list and toggle through the existing saved API', async () => {
  authApi.me.mockResolvedValue({ user });
  savedApi.list.mockResolvedValue({ businesses: [], listings: [{ id: 'l1' }] });
  savedApi.unsaveListing.mockResolvedValue({});
  renderCards(<ListingCard listing={listing} />);
  const heart = await screen.findByRole('button', { name: 'Remove Gel nails from saved' });
  expect(heart).toHaveAttribute('aria-pressed', 'true');
  await userEvent.click(heart);
  await waitFor(() => expect(savedApi.unsaveListing).toHaveBeenCalledWith('l1'));
  expect(await screen.findByRole('button', { name: 'Save Gel nails' })).toHaveAttribute('aria-pressed', 'false');
});
