import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiError, renderApp } from '../../test/utils';
import { authService } from '../../services/authService';

vi.mock('../../services/authService', () => ({
  authService: { register: vi.fn(), refresh: vi.fn(), resendVerification: vi.fn() },
}));

async function fill(user, { name = 'Alex Rivera', email = 'alex@example.com', password = 'Sup3r$ecret!', confirm = password } = {}) {
  await user.type(screen.getByLabelText('Full name'), name);
  await user.type(screen.getByLabelText('Email address'), email);
  await user.type(screen.getByLabelText('Password', { selector: 'input' }), password);
  await user.type(screen.getByLabelText('Confirm password', { selector: 'input' }), confirm);
}

describe('RegisterPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('validates every field before calling the API', async () => {
    const user = userEvent.setup();
    renderApp('/register');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Full name is required')).toBeInTheDocument();
    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(screen.getByText('Please confirm your password')).toBeInTheDocument();
    expect(authService.register).not.toHaveBeenCalled();
  });

  it('shows password rules and mismatches live', async () => {
    const user = userEvent.setup();
    renderApp('/register');
    await fill(user, { password: 'weakpass', confirm: 'different' });
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText(/Password must contain an uppercase letter/)).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
    expect(screen.getByText('At least 8 characters').closest('li')).toHaveTextContent('(met)');
    expect(screen.getByText('A number').closest('li')).toHaveTextContent('(not met)');
  });

  it('registers and moves to the check-your-inbox screen', async () => {
    authService.register.mockResolvedValue({ message: 'ok', email: 'alex@example.com' });
    const user = userEvent.setup();
    const { router } = renderApp('/register');
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/check-email'));
    expect(authService.register).toHaveBeenCalledWith({
      fullName: 'Alex Rivera',
      email: 'alex@example.com',
      password: 'Sup3r$ecret!',
      confirmPassword: 'Sup3r$ecret!',
    });
    expect(await screen.findByRole('heading', { name: 'Check your inbox' })).toBeInTheDocument();
    expect(screen.getByText('alex@example.com')).toBeInTheDocument();
  });

  it('shows a duplicate-email error on the email field', async () => {
    authService.register.mockRejectedValue(apiError(409, 'email_taken', 'An account with this email already exists.'));
    const user = userEvent.setup();
    renderApp('/register');
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('An account with this email already exists.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email address')).toHaveAttribute('aria-invalid', 'true');
  });
});
