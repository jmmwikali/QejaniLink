import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Login, Register } from './AuthPages';
import * as AuthModule from '../../contexts/AuthContext';
import { catalogApi } from '../../services/endpoints';

const login = jest.fn(); const registerFn = jest.fn();
beforeEach(() => {
  login.mockReset(); registerFn.mockReset();
  jest.spyOn(AuthModule, 'useAuth').mockReturnValue({ login, register: registerFn });
  jest.spyOn(catalogApi, 'universities').mockResolvedValue({ universities: [{ id: 'u1', name: 'University of Nairobi' }] });
});
afterEach(() => jest.restoreAllMocks());
const wrap = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);

test('login form validates before calling the API', async () => {
  wrap(<Login />);
  await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
  expect(await screen.findByText(/valid email/i)).toBeInTheDocument(); expect(screen.getByText(/password is required/i)).toBeInTheDocument(); expect(login).not.toHaveBeenCalled();
});
test('login submits trimmed credentials and shows server errors', async () => {
  login.mockRejectedValueOnce(Object.assign(new Error('Incorrect email or password'), { fieldErrors: {} }));
  wrap(<Login />);
  await userEvent.type(screen.getByLabelText('Email'), 'amina@test.dev'); await userEvent.type(screen.getByLabelText('Password'), 'wrongpass1');
  await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
  await waitFor(() => expect(login).toHaveBeenCalledWith({ email: 'amina@test.dev', password: 'wrongpass1' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password');
});
test('register enforces the password policy and never sends a role', async () => {
  registerFn.mockResolvedValue({});
  wrap(<Register />);
  await userEvent.type(screen.getByLabelText(/full name/i), 'Amina Wanjiru'); await userEvent.type(screen.getByLabelText('Email'), 'amina@test.dev'); await userEvent.type(screen.getByLabelText('Password'), 'short');
  await userEvent.click(screen.getByRole('button', { name: /create account/i }));
  expect(await screen.findByText(/at least 8 characters/i)).toBeInTheDocument(); expect(registerFn).not.toHaveBeenCalled();
  await userEvent.clear(screen.getByLabelText('Password')); await userEvent.type(screen.getByLabelText('Password'), 'Password123');
  await userEvent.click(screen.getByRole('button', { name: /create account/i }));
  await waitFor(() => expect(registerFn).toHaveBeenCalled());
  expect(registerFn.mock.calls[0][0]).not.toHaveProperty('role');
  expect(registerFn.mock.calls[0][0]).toMatchObject({ fullName: 'Amina Wanjiru', email: 'amina@test.dev' });
});
