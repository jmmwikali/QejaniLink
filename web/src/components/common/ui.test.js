import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfirmDialog, EmptyState, Pagination, StatusBadge, Stars, StarInput } from './ui';

test('StatusBadge shows a friendly label', () => { render(<StatusBadge status="PENDING_RESPONSE" />); expect(screen.getByText('Awaiting reply')).toBeInTheDocument(); });
test('Stars announce the rating accessibly', () => { render(<Stars value={4} count={12} />); expect(screen.getByLabelText('4.0 out of 5 stars')).toBeInTheDocument(); });
test('StarInput selects a rating', async () => { const fn = jest.fn(); render(<StarInput value={0} onChange={fn} />); await userEvent.click(screen.getByRole('radio', { name: '4 stars' })); expect(fn).toHaveBeenCalledWith(4); });
test('EmptyState explains what to do', () => { render(<EmptyState title="Nothing yet" action={<button>Go</button>}>Try exploring.</EmptyState>); expect(screen.getByText('Nothing yet')).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Go' })).toBeInTheDocument(); });
test('Pagination hides for one page and navigates otherwise', async () => {
  const { container, rerender } = render(<Pagination pagination={{ page: 1, totalPages: 1 }} onPage={() => {}} />); expect(container).toBeEmptyDOMElement();
  const fn = jest.fn(); rerender(<Pagination pagination={{ page: 2, totalPages: 3 }} onPage={fn} />);
  await userEvent.click(screen.getByRole('button', { name: /next/i })); expect(fn).toHaveBeenCalledWith(3);
  await userEvent.click(screen.getByRole('button', { name: /previous/i })); expect(fn).toHaveBeenCalledWith(1);
});
test('ConfirmDialog requires a note when asked and surfaces failures', async () => {
  const onConfirm = jest.fn().mockRejectedValueOnce(new Error('Server said no')).mockResolvedValue(); const onClose = jest.fn();
  render(<ConfirmDialog title="Decline" withNote noteRequired noteLabel="Reason" onConfirm={onConfirm} onClose={onClose} />);
  await userEvent.click(screen.getByRole('button', { name: 'Confirm' })); expect(await screen.findByText('Reason is required')).toBeInTheDocument(); expect(onConfirm).not.toHaveBeenCalled();
  await userEvent.type(screen.getByLabelText(/reason/i), 'Fully booked'); await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
  expect(await screen.findByText('Server said no')).toBeInTheDocument(); expect(onClose).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Confirm' })); expect(onConfirm).toHaveBeenLastCalledWith('Fully booked');
});
