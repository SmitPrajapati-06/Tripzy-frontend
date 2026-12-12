import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { apiError, renderApp } from '../../test/utils';
import { authService } from '../../services/authService';

vi.mock('../../services/authService', () => ({
  authService: { verifyEmail: vi.fn(), refresh: vi.fn(), resendVerification: vi.fn() },
}));

const TOKEN = 'a'.repeat(43);

describe('VerifyEmailPage', () => {
  it('verifies once, strips the token from the URL and shows success', async () => {
    authService.verifyEmail.mockResolvedValue({ message: 'Your email is verified.', email: 'alex@example.com', email_changed: false });
    const { router } = renderApp(`/verify-email?token=${TOKEN}`);
    expect(await screen.findByRole('heading', { name: "You're verified!" })).toBeInTheDocument();
    expect(authService.verifyEmail).toHaveBeenCalledTimes(1);
    expect(authService.verifyEmail).toHaveBeenCalledWith(TOKEN);
    expect(router.state.location.search).toBe('');
    expect(screen.getByRole('link', { name: 'Continue to sign in' })).toHaveAttribute('href', '/login');
  });

  it('shows the failure screen with a resend form for expired links', async () => {
    authService.verifyEmail.mockRejectedValue(apiError(400, 'token_expired', 'This verification link has expired.'));
    renderApp(`/verify-email?token=${'b'.repeat(43)}`);
    expect(await screen.findByRole('heading', { name: 'Verification failed' })).toBeInTheDocument();
    expect(screen.getByText('This verification link has expired.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resend verification email' })).toBeDisabled();
  });

  it('handles a missing token', async () => {
    renderApp('/verify-email');
    expect(await screen.findByRole('heading', { name: 'Verification link missing' })).toBeInTheDocument();
  });
});
