import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp, signedInState, testUser } from '../test/utils';
import { authService } from '../services/authService';

vi.mock('../services/authService', () => ({ authService: { refresh: vi.fn(), logout: vi.fn() } }));
vi.mock('../services/tripService', () => ({
  tripService: {
    list: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, page_size: 12, pages: 0 }),
    stats: vi.fn().mockResolvedValue({ upcoming: 0, active: 0, completed: 0, archived: 0, total: 0 }),
  },
}));

describe('route protection', () => {
  it.each([
    '/dashboard',
    '/profile',
    '/profile/edit',
    '/profile/avatar',
    '/profile/password',
    '/profile/notifications',
    '/profile/activity',
    '/notifications',
    '/trips',
    '/trips/new',
    '/trips/archived',
    '/trips/0b7c1a5e-0000-4000-8000-000000000001',
    '/trips/0b7c1a5e-0000-4000-8000-000000000001/settings',
    '/trips/0b7c1a5e-0000-4000-8000-000000000001/activity',
    '/trips/0b7c1a5e-0000-4000-8000-000000000001/reports',
  ])(
    'redirects anonymous visitors from %s to /login',
    async (path) => {
      const { router } = renderApp(path);
      await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
      expect(router.state.location.state).toEqual({ from: path });
      expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    },
  );

  it('renders protected pages for signed-in users', async () => {
    renderApp('/profile', { preloadedState: signedInState() });
    expect(await screen.findByRole('heading', { name: 'Alex Rivera' })).toBeInTheDocument();
  });

  it('sends signed-in users away from the login page', async () => {
    const { router } = renderApp('/login', { preloadedState: signedInState() });
    await waitFor(() => expect(router.state.location.pathname).toBe('/dashboard'));
  });

  it('offers a retry, not the sign-in page, when the server cannot be reached', async () => {
    localStorage.setItem('tripzy.session', '1');
    authService.refresh.mockResolvedValue({ access_token: 'tok', expires_in: 900, user: testUser });
    const { router } = renderApp('/profile', {
      preloadedState: { auth: { accessToken: null, expiresIn: null, status: 'unreachable' }, user: { current: null, loading: false } },
    });
    expect(screen.getByRole('heading', { name: "We can't reach Tripzy" })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Alex Rivera' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/profile');
  });

  it('shows a loader while the session is being restored', () => {
    renderApp('/dashboard', {
      preloadedState: { auth: { accessToken: null, expiresIn: null, status: 'checking' }, user: { current: null, loading: false } },
    });
    expect(screen.getByText('Restoring your session…')).toBeInTheDocument();
    expect(authService.refresh).not.toHaveBeenCalled();
  });
});
