import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { RouteError } from './RouteError';
import { OfflineBanner } from '../components/OfflineBanner';
import { reportError } from '../services/errorReporting';

const crash = (message) => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const Broken = () => {
    throw new Error(message);
  };
  const router = createMemoryRouter([{ errorElement: <RouteError />, children: [{ path: '/', element: <Broken /> }] }]);
  return render(<RouterProvider router={router} />);
};

describe('a page that crashes', () => {
  beforeEach(() => sessionStorage.setItem('tripzy.reloaded', String(Date.now())));

  it('shows a way out and no technical details', () => {
    crash('Cannot read properties of undefined (reading secretThing)');
    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload the page' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the dashboard' })).toHaveAttribute('href', '/dashboard');
    expect(screen.queryByText(/secretThing/)).not.toBeInTheDocument();
  });

  it('explains a page file that disappeared in an update', () => {
    crash('Failed to fetch dynamically imported module: https://x/assets/TripsPage-abc.js');
    expect(screen.getByRole('heading', { name: "This page couldn't load" })).toBeInTheDocument();
  });
});

describe('error reports', () => {
  it('carry no query strings and are sent once', () => {
    vi.stubEnv('DEV', false);
    const send = vi.spyOn(globalThis, 'fetch').mockResolvedValue({});
    const error = Object.assign(new Error('Broke at /invite?token=supersecret'), { stack: 'at /reset-password?token=supersecret' });
    reportError(error);
    reportError(error);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][1].body).not.toContain('supersecret');
    vi.unstubAllEnvs();
  });
});

describe('offline banner', () => {
  it('appears while offline', () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    render(<OfflineBanner />);
    expect(screen.queryByText(/You're offline/)).not.toBeInTheDocument();
    online.mockReturnValue(false);
    act(() => window.dispatchEvent(new Event('offline')));
    expect(screen.getByText(/You're offline/)).toBeInTheDocument();
  });
});
