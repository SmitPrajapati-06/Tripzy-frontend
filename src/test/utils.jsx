import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { makeStore } from '../app/store';
import { routes } from '../routes/routes';
import { CelebrationLayer } from '../components/celebrations/CelebrationLayer';
import { Toaster } from '../components/ui/Toaster';

export const testUser = {
  id: '6a1f6c9e-8c5b-4a0e-9c0e-1d2b3c4d5e6f',
  full_name: 'Alex Rivera',
  email: 'alex@example.com',
  avatar_id: null,
  is_email_verified: true,
  email_verified_at: '2026-12-01T10:00:00Z',
  status: 'active',
  created_at: '2026-12-01T09:00:00Z',
  updated_at: '2026-12-01T09:00:00Z',
  password_changed_at: null,
  last_login_at: null,
};

export const signedInState = (user = testUser) => ({
  auth: { accessToken: 'test-access-token', expiresIn: 900, status: 'authenticated' },
  user: { current: user, loading: false },
});

export const signedOutState = () => ({
  auth: { accessToken: null, expiresIn: null, status: 'unauthenticated' },
  user: { current: null, loading: false },
});

/** Render the real route tree at `route` with a fresh store. */
export function renderApp(route, { preloadedState = signedOutState(), state } = {}) {
  const store = makeStore(preloadedState);
  const router = createMemoryRouter(routes, { initialEntries: [state ? { pathname: route, state } : route] });
  const utils = render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <CelebrationLayer />
      <Toaster />
    </Provider>,
  );
  return { ...utils, store, router };
}

/** An axios-like error object as produced by the API. */
export function apiError(status, code, message, details) {
  const error = new Error(message);
  error.response = { status, data: { error: { code, message, ...(details ? { details } : {}) } } };
  return error;
}
