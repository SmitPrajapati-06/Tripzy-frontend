import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiError, renderApp, signedInState, signedOutState, testUser } from '../../test/utils';
import { makeTrip } from '../../test/trips';
import { makeStore } from '../../app/store';
import { activityService } from '../../services/activityService';
import { api } from '../../services/apiClient';
import { memberService } from '../../services/memberService';
import { tripService } from '../../services/tripService';
import { MINE, fetchActivity } from '../../features/activity/activitySlice';
import { sessionExpired } from '../../features/auth/authSlice';
import { remoteDataChanged } from '../../features/realtime/realtimeActions';
import { activityChanges, actorName, dayLabel, groupByDay } from '../../utils/activity';

vi.mock('../../services/activityService', async (original) => ({ ...(await original()), activityService: { trip: vi.fn(), mine: vi.fn(), get: vi.fn() } }));
vi.mock('../../services/memberService', () => ({ memberService: { list: vi.fn(), mine: vi.fn() } }));
vi.mock('../../services/tripService', () => ({ tripService: { get: vi.fn(), list: vi.fn(), stats: vi.fn() } }));
vi.mock('../../services/authService', () => ({ authService: { refresh: vi.fn(), logout: vi.fn() } }));

const signedIn = { preloadedState: signedInState() };
const BOB = { id: '0b7c1a5e-0000-4000-8000-00000000b0b0', full_name: 'Bob Stone', avatar_id: null };
const ME = { id: testUser.id, full_name: testUser.full_name, avatar_id: null };
const trip = makeTrip({ name: 'Goa Getaway' });

let n = 0;
const entryOf = (o = {}) => {
  n += 1;
  return {
    id: `0b7c1a5e-0000-4000-9000-${String(n).padStart(12, '0')}`,
    category: 'expense', action: 'expense_created', description: `added “Dinner ${n}” (₹600.00)`, actor: BOB, target: null,
    trip: { id: trip.id, name: trip.name },
    entity: { type: 'expense', id: 'x', name: `Dinner ${n}`, url: `/trips/${trip.id}/expenses/x`, deleted: false },
    changes: [], currency: 'INR', reason: null, invited_email: null, created_at: new Date().toISOString(), correlation_id: null, ...o,
  };
};
const pageOf = (items, next_cursor = null) => ({ items, next_cursor });
const changesOf = (entry) => Object.fromEntries(activityChanges(entryOf(entry)).map((c) => [c.label, [c.from, c.to]]));
const open = (search = '') => renderApp(`/trips/${trip.id}/activity${search}`, signedIn);
const lastQuery = () => activityService.trip.mock.lastCall[1];
const row = (text) => screen.getByText(text).closest('li');

beforeEach(() => {
  [...Object.values(activityService), ...Object.values(memberService), ...Object.values(tripService)].forEach((fn) => fn.mockReset());
  tripService.get.mockResolvedValue(trip);
  memberService.mine.mockResolvedValue([]);
  memberService.list.mockResolvedValue({
    items: [
      { id: 'm1', user: ME, role: 'admin', is_me: true },
      { id: 'm2', user: BOB, role: 'member', is_me: false },
    ],
    total: 2, page: 1, page_size: 50, pages: 1,
  });
  activityService.trip.mockResolvedValue(pageOf([]));
  activityService.mine.mockResolvedValue(pageOf([]));
});

describe('Trip activity page', () => {
  it('lists entries by day, with actor, time, category and a link', async () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    activityService.trip.mockResolvedValue(
      pageOf([
        entryOf({ description: 'added “Boat”' }),
        entryOf({ description: 'left the trip', action: 'member_left', category: 'member', actor: ME, created_at: yesterday.toISOString(), entity: { type: 'member', id: ME.id, name: ME.full_name, url: null, deleted: false } }),
        entryOf({ description: 'closed an invitation nobody answered in time', action: 'invitation_expired', category: 'member', actor: null, created_at: '2025-03-04T10:00:00Z' }),
      ]),
    );
    open();
    const today = await screen.findByRole('region', { name: 'Today' });
    expect(within(today).getByText('Bob Stone')).toBeInTheDocument();
    expect(within(today).getByRole('link', { name: /^Open Dinner/ })).toHaveAttribute('href', `/trips/${trip.id}/expenses/x`);
    expect(within(today).getByText('Expenses')).toBeInTheDocument();
    const second = screen.getByRole('region', { name: 'Yesterday' });
    expect(within(second).getByText('You')).toBeInTheDocument();
    expect(within(second).queryByRole('link')).not.toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: /2025/ })).getByText('Tripzy')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Activity' })).toHaveAttribute('aria-current', 'page');
    expect(activityService.trip).toHaveBeenCalledWith(trip.id, expect.objectContaining({ category: '', sort: 'newest', limit: 30 }));
  });

  it('offers no way to change history', async () => {
    activityService.trip.mockResolvedValue(pageOf([entryOf()]));
    open();
    await screen.findByRole('region', { name: 'Today' });
    expect(screen.queryByRole('button', { name: /edit|delete|remove|undo/i })).not.toBeInTheDocument();
  });

  it('shows before and after values of edits, a few at a time', async () => {
    activityService.trip.mockResolvedValue(
      pageOf([
        entryOf({
          action: 'expense_updated', description: 'changed it',
          changes: [
            { field: 'amount_minor', old: 60_000, new: 100_050 },
            { field: 'title', old: 'Dinner', new: 'Late dinner' },
            { field: 'split_type', old: 'equal', new: 'shares' },
            { field: 'category', old: 'Food', new: 'Other' },
          ],
        }),
        entryOf({ description: 'added it', changes: [{ field: 'amount_minor', old: null, new: 777 }] }),
      ]),
    );
    open();
    const li = (await screen.findByText(/changed it/)).closest('li');
    expect(li).toHaveTextContent('Amount: was ₹600.00 now ₹1,000.50');
    expect(li).toHaveTextContent('Split: was Equal split now Shares');
    expect(li).toHaveTextContent('and 1 more');
    expect(li).not.toHaveTextContent('Other');
    expect(row(/added it/)).not.toHaveTextContent('₹7.77');
  });

  it('says so when there is nothing yet, and when nothing matches', async () => {
    const user = userEvent.setup();
    open();
    expect(await screen.findByText('No activity yet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Expenses' }));
    expect(await screen.findByText('Nothing matches')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]);
    expect(await screen.findByText('No activity yet')).toBeInTheDocument();
  });

  it('shows a loading state, and an error with a retry', async () => {
    const user = userEvent.setup();
    let fail;
    activityService.trip.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    open();
    expect(await screen.findByText('Loading activity…')).toBeInTheDocument();
    fail(apiError(503, 'x', 'The server is resting.'));
    expect(await screen.findByRole('alert')).toHaveTextContent('The server is resting.');
    activityService.trip.mockResolvedValue(pageOf([entryOf({ description: 'worked' })]));
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/worked/)).toBeInTheDocument();
  });

  it('loads more with the cursor, without repeating entries', async () => {
    const user = userEvent.setup();
    const [a, b, c] = [entryOf({ description: 'entry-a' }), entryOf({ description: 'entry-b' }), entryOf({ description: 'entry-c' })];
    activityService.trip.mockResolvedValueOnce(pageOf([a, b], 'cur-1'));
    open();
    await screen.findByText(/entry-a/);
    activityService.trip.mockRejectedValueOnce(apiError(500, 'x', 'Not now.'));
    await user.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('Not now.')).toBeInTheDocument();
    expect(screen.getByText(/entry-a/)).toBeInTheDocument();
    activityService.trip.mockResolvedValueOnce(pageOf([b, c]));
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/entry-c/)).toBeInTheDocument();
    expect(lastQuery().cursor).toBe('cur-1');
    expect(screen.getAllByText(/entry-b/)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
  });
});

describe('Filters', () => {
  it('asks the server, keeps them in the address, and restores them from it', async () => {
    const user = userEvent.setup();
    const { router } = open();
    await screen.findByText('No activity yet');
    await user.click(screen.getByRole('button', { name: 'Settlements' }));
    await waitFor(() => expect(lastQuery().category).toBe('settlement'));
    await user.click(screen.getByRole('button', { name: /^Filters/ }));
    await user.selectOptions(screen.getByLabelText('Person'), BOB.id);
    await user.selectOptions(screen.getByLabelText('Action'), 'settlement_confirmed');
    expect(within(screen.getByLabelText('Action')).queryByRole('option', { name: 'Expense added' })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Sort activity'), 'oldest');
    await user.type(screen.getByLabelText('Search activity'), 'taxi{Enter}');
    await waitFor(() =>
      expect(lastQuery()).toMatchObject({ category: 'settlement', action: 'settlement_confirmed', memberId: BOB.id, sort: 'oldest', q: 'taxi' }),
    );
    const params = new URLSearchParams(router.state.location.search);
    expect(Object.fromEntries(params)).toEqual({ category: 'settlement', action: 'settlement_confirmed', member: BOB.id, sort: 'oldest', q: 'taxi' });
    // Another category can't keep an action that never happens in it.
    await user.click(screen.getByRole('button', { name: 'Trip' }));
    await waitFor(() => expect(lastQuery()).toMatchObject({ category: 'trip', action: '' }));
  });

  it('opens with the filters of a shared link, ignoring nonsense', async () => {
    open('?category=expense&from=2026-01-01&to=2026-01-31&member=drop-table&action=trip_created&sort=sideways');
    await waitFor(() => expect(activityService.trip).toHaveBeenCalled());
    expect(lastQuery()).toMatchObject({ category: 'expense', dateFrom: '2026-01-01', dateTo: '2026-01-31', memberId: '', action: '', sort: 'newest' });
    expect(await screen.findByLabelText('From')).toBeVisible();
  });

  it('explains an impossible date range instead of sending it', async () => {
    open('?from=2026-03-02&to=2026-03-01');
    expect(await screen.findByText('This is before the start date')).toBeInTheDocument();
    expect(lastQuery()).toMatchObject({ dateFrom: '2026-03-02', dateTo: '' });
  });

  it('sends the reader’s time zone with dates', async () => {
    const { activityService: real } = await vi.importActual('../../services/activityService');
    const get = vi.spyOn(api, 'get').mockResolvedValue({ data: {} });
    await real.trip('t', { dateFrom: '2026-01-01', q: '', sort: 'newest', limit: 30 });
    const { params } = get.mock.lastCall[1];
    expect(params).toMatchObject({ date_from: '2026-01-01', limit: 30 });
    expect(params.timezone).toBeTruthy();
    expect(params.search).toBeUndefined();
    get.mockRestore();
  });
});

describe('Details', () => {
  const full = () =>
    entryOf({
      action: 'settlement_reversed', category: 'settlement', description: 'reversed a confirmed payment of ₹100.00 from Alex Rivera', target: ME,
      changes: [{ field: 'status', old: 'confirmed', new: 'reversed' }], reason: 'Wrong person paid',
      entity: { type: 'settlement', id: 's', name: null, url: `/trips/${trip.id}/settlements`, deleted: false },
    });

  it('opens from the list, shows everything, and closes with Escape', async () => {
    const user = userEvent.setup();
    const entry = full();
    activityService.trip.mockResolvedValue(pageOf([entry]));
    activityService.get.mockResolvedValue(entry);
    const { router } = open();
    await user.click(await screen.findByRole('button', { name: /reversed a confirmed payment/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Activity details' });
    expect(await within(dialog).findByText('Wrong person paid')).toBeInTheDocument();
    expect(activityService.get).toHaveBeenCalledWith(entry.id);
    expect(within(dialog).getByText('Goa Getaway')).toBeInTheDocument();
    expect(dialog).toHaveTextContent('Status: was Confirmed now Reversed');
    expect(within(dialog).getByRole('link', { name: 'View settlements' })).toHaveAttribute('href', `/trips/${trip.id}/settlements`);
    expect(router.state.location.search).toContain(entry.id);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(router.state.location.search).toBe('');
  });

  it('explains deleted things without a dead link', async () => {
    const entry = entryOf({ action: 'expense_deleted', description: 'deleted “Dinner”', changes: [{ field: 'amount_minor', old: 500, new: null }], entity: { type: 'expense', id: 'x', name: 'Dinner', url: null, deleted: true } });
    activityService.get.mockResolvedValue(entry);
    open(`?entry=${entry.id}`);
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(/deleted since/)).toBeInTheDocument();
    expect(within(dialog).getByText('Values at the time')).toBeInTheDocument();
    expect(dialog).toHaveTextContent('Amount: was ₹5.00');
    expect(within(dialog).queryByRole('link')).not.toBeInTheDocument();
  });

  it('handles an entry that is not available, and a failure', async () => {
    const user = userEvent.setup();
    activityService.get.mockRejectedValueOnce(apiError(404, 'activity_not_found', 'Activity not found.'));
    const id = entryOf().id;
    const { unmount } = open(`?entry=${id}`);
    expect(await screen.findByText('This entry isn’t available.')).toBeInTheDocument();
    unmount();
    activityService.get.mockRejectedValueOnce(apiError(500, 'x', 'Oops.'));
    open(`?entry=${id}`);
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText('Oops.');
    activityService.get.mockResolvedValueOnce(entryOf({ description: 'got there' }));
    await user.click(within(dialog).getByRole('button', { name: 'Try again' }));
    expect(await within(dialog).findByText(/got there/)).toBeInTheDocument();
  });

  it('never follows a link out of the app', async () => {
    const entry = entryOf({ entity: { type: 'expense', id: 'x', name: 'Bad', url: '//evil.example', deleted: false } });
    activityService.trip.mockResolvedValue(pageOf([entry]));
    open();
    await screen.findByRole('region', { name: 'Today' });
    expect(screen.queryByRole('link', { name: 'Open Bad' })).not.toBeInTheDocument();
  });
});

describe('My activity', () => {
  it('includes account entries and names the trip', async () => {
    activityService.mine.mockResolvedValue(
      pageOf([
        entryOf({ category: 'account', action: 'account_password_changed', description: 'changed the password', actor: ME, trip: null, entity: { type: 'account', id: ME.id, name: null, url: '/profile', deleted: false } }),
        entryOf({ actor: ME, description: 'added something' }),
      ]),
    );
    renderApp('/profile/activity', signedIn);
    expect(await screen.findByRole('heading', { level: 1, name: 'My activity' })).toBeInTheDocument();
    expect(await screen.findByText(/changed the password/)).toBeInTheDocument();
    expect(row(/added something/)).toHaveTextContent('Goa Getaway');
    await userEvent.click(screen.getByRole('button', { name: 'Account' }));
    await waitFor(() => expect(activityService.mine.mock.lastCall[0].category).toBe('account'));
    await userEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    expect(screen.queryByLabelText('Person')).not.toBeInTheDocument();
    expect(activityService.trip).not.toHaveBeenCalled();
  });

  it('is reachable from the profile', async () => {
    renderApp('/profile', signedIn);
    expect(await screen.findByRole('link', { name: 'My activity' })).toHaveAttribute('href', '/profile/activity');
  });
});

describe('Live updates', () => {
  it('adds what is new in front, keeping older pages', async () => {
    const user = userEvent.setup();
    const [first, second] = [entryOf({ description: 'alpha entry' }), entryOf({ description: 'beta entry' })];
    activityService.trip.mockResolvedValueOnce(pageOf([first], 'c'));
    const { store } = open();
    await screen.findByText(/alpha entry/);
    activityService.trip.mockResolvedValueOnce(pageOf([second]));
    await user.click(screen.getByRole('button', { name: 'Show more' }));
    await screen.findByText(/beta entry/);
    const fresh = entryOf({ description: 'brand new' });
    activityService.trip.mockResolvedValueOnce(pageOf([fresh, first], 'c'));
    act(() => void store.dispatch(remoteDataChanged({ tripIds: [trip.id] })));
    await screen.findByText(/brand new/);
    expect(screen.getAllByRole('button', { name: /Show details/ }).map((b) => b.textContent)).toEqual([
      expect.stringContaining('brand new'), expect.stringContaining('alpha entry'), expect.stringContaining('beta entry'),
    ]);
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument(); // still at the end
  });

  it('ignores other trips', async () => {
    const { store } = open();
    await screen.findByText('No activity yet');
    const calls = activityService.trip.mock.calls.length;
    act(() => void store.dispatch(remoteDataChanged({ tripIds: ['another'] })));
    act(() => void store.dispatch(remoteDataChanged({ others: true, except: [trip.id] })));
    await new Promise((r) => setTimeout(r, 30));
    expect(activityService.trip).toHaveBeenCalledTimes(calls);
  });

  it('keeps what is shown when a refresh fails', async () => {
    activityService.trip.mockResolvedValueOnce(pageOf([entryOf({ description: 'kept' })]));
    const { store } = open();
    await screen.findByText(/kept/);
    activityService.trip.mockRejectedValueOnce(apiError(500, 'x', 'Oops.'));
    act(() => void store.dispatch(remoteDataChanged({ others: true })));
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't refresh the activity");
    expect(screen.getByText(/kept/)).toBeInTheDocument();
  });
});

describe('activity state', () => {
  const deferred = () => {
    let resolve;
    const promise = new Promise((r) => (resolve = r));
    return { promise, resolve };
  };

  it('ignores answers to questions nobody is asking any more', async () => {
    const store = makeStore(signedInState());
    const [slow, fast] = [deferred(), deferred()];
    activityService.trip.mockReturnValueOnce(slow.promise).mockReturnValueOnce(fast.promise);
    const one = store.dispatch(fetchActivity({ scope: 't', query: { category: 'trip' } }));
    const two = store.dispatch(fetchActivity({ scope: 't', query: { category: 'expense' } }));
    fast.resolve(pageOf([entryOf({ description: 'wanted' })]));
    await two;
    slow.resolve(pageOf([entryOf({ description: 'stale' })]));
    await one;
    expect(store.getState().activity.t.items.map((e) => e.description)).toEqual(['wanted']);
  });

  it('drops a next page that no longer follows what is shown', async () => {
    const store = makeStore(signedInState());
    const ask = (more) => store.dispatch(fetchActivity({ scope: 't', query: {}, more }));
    activityService.trip.mockResolvedValueOnce(pageOf([entryOf()], 'c1'));
    await ask();
    const more = deferred();
    activityService.trip.mockReturnValueOnce(more.promise);
    const pending = ask(true);
    const fresh = entryOf({ description: 'far newer' });
    activityService.trip.mockResolvedValueOnce(pageOf([fresh], 'c2')); // more than a page of news: a gap
    await ask();
    more.resolve(pageOf([entryOf()]));
    await pending;
    expect(store.getState().activity.t).toMatchObject({ items: [fresh], cursor: 'c2', loadingMore: false });
  });

  it('is forgotten on sign-out', async () => {
    const store = makeStore(signedOutState());
    activityService.mine.mockResolvedValueOnce(pageOf([entryOf()]));
    await store.dispatch(fetchActivity({ scope: MINE, query: {} }));
    expect(store.getState().activity[MINE].items).toHaveLength(1);
    store.dispatch(sessionExpired());
    expect(store.getState().activity).toEqual({});
  });
});

describe('wording', () => {
  it('names the actor', () => {
    expect(actorName(entryOf({ actor: ME }), ME.id)).toBe('You');
    expect(actorName(entryOf(), ME.id)).toBe('Bob Stone');
    expect(actorName(entryOf({ actor: null, action: 'invitation_declined' }), ME.id)).toBe('Someone');
    expect(actorName(entryOf({ actor: null, action: 'account_session_revoked' }), ME.id)).toBe('Tripzy');
  });

  it('formats each kind of value', () => {
    expect(
      changesOf({
        changes: [
          { field: 'estimated_budget_minor', old: null, new: 1_500_050 },
          { field: 'payers', old: [{ name: 'Asha', amount_minor: 100 }], new: [{ name: 'Asha', amount_minor: 60 }, { name: null, amount_minor: 40 }] },
          { field: 'participants', old: [{ name: 'Asha', split_value: null }], new: [{ name: 'Asha', split_value: 2500, split_type: 'percentage' }, { name: 'Bina', split_value: 2, split_type: 'shares' }] },
          { field: 'access', old: 'member', new: 'none' },
          { field: 'cover_id', old: 'cover-beach', new: 'cover-mountains' },
          { field: 'payment_method', old: null, new: 'upi' },
          { field: 'description', old: 'a', new: null },
          { field: 'something_new', old: 1, new: 2 },
        ],
      }),
    ).toEqual({
      Budget: [null, '₹15,000.50'],
      'Paid by': ['Asha ₹1.00', 'Asha ₹0.60, Former member ₹0.40'],
      'Split between': ['Asha', 'Asha (25%), Bina (2 shares)'],
      Access: ['Member', 'No access'],
      Cover: ['Sunny Beach', 'Misty Peaks'],
      Method: [null, 'UPI'],
      Notes: ['a', null],
      'something new': ['1', '2'],
    });
  });

  it('groups by calendar day in the order given', () => {
    const now = new Date(2026, 2, 10, 9);
    const at = (d, h) => entryOf({ created_at: new Date(2026, 2, d, h).toISOString() });
    const groups = groupByDay([at(10, 8), at(10, 0), at(9, 23), at(1, 12)], now);
    expect(groups.map((g) => [g.label.startsWith('Sunday') ? 'Sunday' : g.label, g.items.length])).toEqual([['Today', 2], ['Yesterday', 1], ['Sunday', 1]]);
    expect(dayLabel(new Date(2026, 2, 9, 23, 59), new Date(2026, 2, 10, 0, 1))).toBe('Yesterday');
  });
});
