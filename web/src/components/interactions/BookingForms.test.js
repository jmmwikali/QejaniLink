import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppointmentForm, OrderForm, ServiceRequestForm } from './BookingForms';
import { interactionApi, listingApi } from '../../services/endpoints';
import { ToastProvider } from '../../contexts/ToastContext';

const wrap = (ui) => render(<MemoryRouter><ToastProvider>{ui}</ToastProvider></MemoryRouter>);
afterEach(() => jest.restoreAllMocks());

test('appointment form: only available slots can be picked, and a time is required', async () => {
  jest.spyOn(listingApi, 'slots').mockResolvedValue({ slots: [{ start: '2030-06-10T06:00:00.000Z', end: '2030-06-10T07:00:00.000Z', available: true }, { start: '2030-06-10T07:00:00.000Z', end: '2030-06-10T08:00:00.000Z', available: false }] });
  const spy = jest.spyOn(interactionApi, 'appointment').mockResolvedValue({ interaction: { id: 'i1' } });
  const listing = { id: 'l1', serviceOptions: [{ id: 'o1', groupName: 'Style', name: 'Plain', price: 800 }] };
  wrap(<AppointmentForm listing={listing} />);
  expect(await screen.findByRole('radio', { name: /^0?9:00/ })).toBeEnabled(); expect(screen.getByRole('radio', { name: /^10:00/ })).toBeDisabled();
  const taken = (await screen.findAllByRole('radio')).filter((r) => r.disabled); expect(taken).toHaveLength(1);
  await userEvent.click(screen.getByRole('button', { name: /request appointment/i }));
  expect(await screen.findByText('Choose a service option')).toBeInTheDocument(); expect(spy).not.toHaveBeenCalled();
  await userEvent.click(screen.getByLabelText(/plain/i)); await userEvent.click(screen.getByRole('button', { name: /request appointment/i }));
  expect(await screen.findByText('Pick a time')).toBeInTheDocument();
});

test('service request form requires items and a collection location, and sends structured quantities', async () => {
  const spy = jest.spyOn(interactionApi, 'serviceRequest').mockResolvedValue({ interaction: { id: 'i2' } });
  const listing = { id: 'l2', serviceOptions: [{ id: 'o1', groupName: 'Items', name: 'Shirts', price: 50, allowQuantity: true }] };
  wrap(<ServiceRequestForm listing={listing} />);
  await userEvent.click(screen.getByRole('button', { name: /send request/i })); expect(await screen.findByText('Select at least one item')).toBeInTheDocument();
  for (let i = 0; i < 5; i++) await userEvent.click(screen.getByRole('button', { name: /more shirts/i }));
  await userEvent.click(screen.getByRole('button', { name: /send request/i })); expect(await screen.findByText(/collection location is required/i)).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText(/collection location/i), 'Hostel B room 12'); await userEvent.click(screen.getByRole('button', { name: /send request/i }));
  await waitFor(() => expect(spy).toHaveBeenCalledWith({ listingId: 'l2', collectionLocation: 'Hostel B room 12', items: [{ optionId: 'o1', quantity: 5 }], note: '' }));
});

test('order form blocks sold-out variants and requires a delivery address', async () => {
  const spy = jest.spyOn(interactionApi, 'order').mockResolvedValue({ interaction: { id: 'i3' } });
  const listing = { id: 'l3', priceMin: 1500, fulfilmentMethods: ['PICKUP', 'DELIVERY'], productVariants: [{ id: 'v1', label: 'Jacket', size: 'M', stock: 0, inStock: false }, { id: 'v2', label: 'Jacket', size: 'L', stock: 2, inStock: true }] };
  wrap(<OrderForm listing={listing} user={{ phone: '0712345678' }} />);
  expect(screen.getByRole('radio', { name: /jacket · m/i })).toBeDisabled(); expect(screen.getByText('Sold out')).toBeInTheDocument(); expect(screen.getByRole('radio', { name: /jacket · l/i })).toBeChecked();
  await userEvent.click(screen.getByLabelText('Delivery')); await userEvent.click(screen.getByRole('button', { name: /place order/i }));
  expect(await screen.findByText('Enter a delivery location')).toBeInTheDocument(); expect(spy).not.toHaveBeenCalled();
  await userEvent.type(screen.getByLabelText(/delivery location/i), 'Hostel A'); await userEvent.click(screen.getByRole('button', { name: /place order/i }));
  await waitFor(() => expect(spy).toHaveBeenCalled()); expect(spy.mock.calls[0][0]).toMatchObject({ listingId: 'l3', fulfilmentMethod: 'DELIVERY', deliveryLocation: 'Hostel A', items: [{ variantId: 'v2', quantity: 1 }] });
});
