import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiError, renderApp, testUser } from '../../test/utils';
import { authService } from '../../services/authService';

vi.mock('../../services/authService', () => ({
  authService: {
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
    register: vi.fn(),
    resendVerification: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
    verifyEmail: vi.fn(),
  },
}));

describe('LoginPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows validation messages and does not call the API for an empty form', async () => {
    const user = userEvent.setup();
    renderApp('/login');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(screen.getByLabelText('Email address')).toHaveAttribute('aria-invalid', 'true');
    expect(authService.login).not.toHaveBeenCalled();
  });

  it('toggles password visibility', async () => {
    const user = userEvent.setup();
    renderApp('/login');
    const input = screen.getByLabelText('Password', { selector: 'input' });
    expect(input).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(input).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(input).toHaveAttribute('type', 'password');
  });

  it('logs in, stores the session in Redux and redirects to the dashboard', async () => {
    authService.login.mockResolvedValue({ access_token: 'abc', expires_in: 900, token_type: 'bearer', user: testUser });
    const user = userEvent.setup();
    const { store, router } = renderApp('/login');
    await user.type(screen.getByLabelText('Email address'), ' alex@example.com ');
    await user.type(screen.getByLabelText('Password', { selector: 'input' }), 'Sup3r$ecret!');
    await user.click(screen.getByRole('checkbox', { name: /Remember me/ }));
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/dashboard'));
    expect(authService.login).toHaveBeenCalledWith({ email: 'alex@example.com', password: 'Sup3r$ecret!', rememberMe: true });
    expect(store.getState().auth).toMatchObject({ accessToken: 'abc', status: 'authenticated' });
    expect(store.getState().user.current.email).toBe('alex@example.com');
    expect(await screen.findByText('Welcome back, Alex!')).toBeInTheDocument();
    expect(localStorage.getItem('tripzy.session')).toBe('1');
  });

  it('shows the API error for wrong credentials', async () => {
    authService.login.mockRejectedValue(apiError(401, 'invalid_credentials', 'Incorrect email or password.'));
    const user = userEvent.setup();
    const { store } = renderApp('/login');
    await user.type(screen.getByLabelText('Email address'), 'alex@example.com');
    await user.type(screen.getByLabelText('Password', { selector: 'input' }), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.');
    expect(store.getState().auth.status).toBe('unauthenticated');
  });

  it('offers to resend the verification email for unverified accounts', async () => {
    authService.login.mockRejectedValue(apiError(403, 'email_not_verified', 'Please verify your email before signing in.'));
    authService.resendVerification.mockResolvedValue({ message: 'Sent' });
    const user = userEvent.setup();
    const { router } = renderApp('/login');
    await user.type(screen.getByLabelText('Email address'), 'new@example.com');
    await user.type(screen.getByLabelText('Password', { selector: 'input' }), 'Sup3r$ecret!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await user.click(await screen.findByRole('button', { name: 'Resend verification email' }));
    expect(authService.resendVerification).toHaveBeenCalledWith('new@example.com');
    await waitFor(() => expect(router.state.location.pathname).toBe('/check-email'));
  });
});
