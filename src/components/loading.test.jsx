import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeTrip, page, stats } from '../test/trips';
import { apiError, renderApp, signedInState } from '../test/utils';
import { tripService } from '../services/tripService';
import { memberService } from '../services/memberService';
import { forgetLists, useListChanges } from '../hooks/useListChanges';
import { PageSkeleton } from './skeletons';
import { UserAvatar } from './avatar/UserAvatar';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';

vi.mock('../services/tripService', () => ({
  tripService: { get: vi.fn(), list: vi.fn(), listArchived: vi.fn(), stats: vi.fn(), create: vi.fn() },
}));
vi.mock('../services/memberService', () => ({ memberService: { list: vi.fn(), mine: vi.fn() } }));
vi.mock('../services/authService', () => ({ authService: { refresh: vi.fn(), logout: vi.fn() } }));

const signedIn = { preloadedState: signedInState() };
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};

beforeEach(() => {
  vi.clearAllMocks();
  tripService.stats.mockResolvedValue(stats());
  memberService.mine.mockResolvedValue([]);
  memberService.list.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 100, pages: 0, counts: null });
});

describe('Page skeletons', () => {
  it.each([
    '/dashboard', '/trips', '/trips/archived', '/trips/new', '/profile', '/profile/edit', '/profile/notifications', '/notifications', '/somewhere/else',
    '/trips/1', '/trips/1/members', '/trips/1/expenses', '/trips/1/expenses/new', '/trips/1/expenses/2', '/trips/1/expenses/2/edit',
    '/trips/1/settlements', '/trips/1/reports', '/trips/1/activity', '/trips/1/settings',
  ])('has one for %s, announced once', (pathname) => {
    const { container } = render(<PageSkeleton pathname={pathname} />);
    expect(screen.getByRole('status')).toHaveTextContent(/^Loading (page|trip)$/);
    expect(container.querySelectorAll('.tz-shimmer').length).toBeGreaterThan(3);
  });

  it('shows nothing personal while the session is being checked', () => {
    renderApp('/dashboard', {
      preloadedState: { ...signedInState(), auth: { accessToken: null, expiresIn: null, status: 'checking' } },
    });
    expect(screen.getByText('Restoring your session…')).toBeInTheDocument();
    expect(screen.queryByText(/Alex/)).not.toBeInTheDocument();
  });
});

describe('Loading real data', () => {
  it('shows a skeleton until the trip arrives, then the trip', async () => {
    const trip = makeTrip({ name: 'Goa Getaway' });
    const answer = deferred();
    tripService.get.mockReturnValue(answer.promise);
    renderApp(`/trips/${trip.id}`, signedIn);
    expect(await screen.findByText('Loading trip')).toBeInTheDocument();
    await act(async () => answer.resolve(trip));
    expect(await screen.findByRole('heading', { level: 1, name: 'Goa Getaway' })).toBeInTheDocument();
    expect(screen.queryByText('Loading trip')).not.toBeInTheDocument();
  });

  it('replaces the skeleton with an error after a timeout, and recovers on retry', async () => {
    const timeout = Object.assign(new Error('timeout of 20000ms exceeded'), { code: 'ECONNABORTED' });
    tripService.list.mockRejectedValueOnce(timeout).mockResolvedValue(page([makeTrip({ name: 'Back again' })]));
    renderApp('/trips', signedIn);
    expect(await screen.findByText("We couldn't load your trips")).toBeInTheDocument();
    expect(screen.queryByText('Loading trips…')).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Back again')).toBeInTheDocument();
  });

  it('keeps what is on screen during a background refresh', async () => {
    const trip = makeTrip({ name: 'Goa Getaway' });
    tripService.get.mockResolvedValueOnce(trip).mockReturnValue(new Promise(() => {}));
    const { store } = renderApp(`/trips/${trip.id}`, signedIn);
    await screen.findByRole('heading', { level: 1, name: 'Goa Getaway' });
    const { fetchTrip } = await import('../features/trips/tripsSlice');
    act(() => void store.dispatch(fetchTrip(trip.id)));
    expect(screen.getByRole('heading', { level: 1, name: 'Goa Getaway' })).toBeInTheDocument();
    expect(screen.queryByText('Loading trip')).not.toBeInTheDocument();
  });

  it('survives leaving the page while a request is running', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const answer = deferred();
    tripService.list.mockReturnValue(answer.promise);
    const { unmount } = renderApp('/trips', signedIn);
    expect(await screen.findByText('Loading trips…')).toBeInTheDocument();
    unmount();
    answer.reject(apiError(500, 'server_error', 'Oops'));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(errors).not.toHaveBeenCalled();
  });
});

describe('Buttons', () => {
  it('cannot be pressed again while busy', async () => {
    const onClick = vi.fn();
    render(
      <Button loading loadingText="Saving…" onClick={onClick}>
        Save
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Saving…' });
    await userEvent.setup().click(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button.querySelector('.tz-spinner')).toBeInTheDocument();
  });
});

describe('Dialogs', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('close at once, leaving only a lifeless copy to fade out', async () => {
    vi.stubGlobal('matchMedia', (query) => ({ matches: query.includes('no-preference') }));
    const props = { title: 'Sure?', onClose: () => {} };
    const { rerender } = render(<Dialog open {...props} />);
    expect(screen.getByRole('dialog', { name: 'Sure?' })).toBeInTheDocument();
    rerender(<Dialog open={false} {...props} />);
    await waitFor(() => expect(document.querySelector('.tz-closing')).not.toBeNull());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
    await waitFor(() => expect(document.querySelector('.tz-closing')).toBeNull());
  });

  it('close without a trace when motion is reduced', async () => {
    const { rerender } = render(<Dialog open title="Sure?" onClose={() => {}} />);
    rerender(<Dialog open={false} title="Sure?" onClose={() => {}} />);
    await act(async () => {});
    expect(document.querySelector('.tz-closing')).toBeNull();
  });
});

describe('Admin crown', () => {
  it('decorates without adding anything to read out', () => {
    const { container, rerender } = render(<UserAvatar name="Asha" crown />);
    expect(container.querySelector('.lucide-crown')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: "Asha's initials" })).toBeInTheDocument();
    rerender(<UserAvatar name="Asha" />);
    expect(container.querySelector('.lucide-crown')).not.toBeInTheDocument();
  });
});

describe('What changed in a list', () => {
  const row = (id, at, version = 1) => ({ id, version, created_at: `2026-12-0${at}T00:00:00Z` });
  const look = (items, scope = 'trip') => renderHook((p) => useListChanges(p.scope, p.items), { initialProps: { scope, items } });
  beforeEach(forgetLists);

  it('marks nothing on the first look', () => {
    expect(look([row('a', 1)]).result.current).toEqual({});
  });

  it('marks what was added or changed since, also after leaving the page', () => {
    look([row('a', 1), row('b', 2)]).unmount();
    expect(look([row('c', 3), row('b', 2, 2), row('a', 1)]).result.current).toEqual({ c: 'new', b: 'changed' });
  });

  it('does not take older rows of another page for new ones', () => {
    look([row('b', 2)]).unmount();
    expect(look([row('a', 1)]).result.current).toEqual({});
    expect(look([row('x', 9)], 'another trip').result.current).toEqual({});
  });
});
