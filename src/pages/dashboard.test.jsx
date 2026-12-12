import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiError, renderApp, signedInState, testUser } from '../test/utils';
import { makeTrip } from '../test/trips';
import { makeStore } from '../app/store';
import { dashboardService } from '../services/dashboardService';
import { memberService } from '../services/memberService';
import { settlementService } from '../services/settlementService';
import { fetchDashboardTrips, fetchSummary } from '../features/dashboard/dashboardSlice';
import { remoteDataChanged } from '../features/realtime/realtimeActions';

configure({ asyncUtilTimeout: 5000 });

vi.mock('../services/memberService', () => ({ memberService: { mine: vi.fn(), acceptMine: vi.fn(), declineMine: vi.fn() } }));
vi.mock('../services/settlementService', async (importOriginal) => ({ ...(await importOriginal()), settlementService: { confirm: vi.fn() } }));
vi.mock('../services/tripService', () => ({ tripService: { list: vi.fn(), stats: vi.fn(), get: vi.fn() } }));
vi.mock('../services/authService', () => ({ authService: { refresh: vi.fn(), logout: vi.fn() } }));

const signedIn = { preloadedState: signedInState() };
const BOB = { id: 'bob', full_name: 'Bob Stone', avatar_id: null };
const inr = (o = {}) => ({
  currency: 'INR', trip_count: 2, expense_count: 4, total_expenses_minor: 12_345_650, paid_minor: 300_000, share_minor: 100_000,
  you_owe_minor: 45_075, youre_owed_minor: 200_000, outstanding_minor: 245_075, settled_paid_minor: 1_000, settled_received_minor: 2_000,
  pending_paid_minor: 0, pending_received_minor: 0, ...o,
});
const summaryOf = (o = {}) => ({
  trips: { total: 7, upcoming: 2, active: 3, completed: 2, archived: 1 },
  finances: [inr()],
  pending_settlements: { to_confirm: 1, awaiting_others: 4, total: 5 },
  pending_invitations: 0, unread_notifications: 0, balances_consistent: true, ...o,
});
const tripOf = (o = {}) => ({ ...makeTrip(), my_role: 'viewer', total_expenses_minor: 500_000, my_balance_minor: -125_050, last_activity_at: '2026-12-10T10:00:00Z', ...o });
const tripsOf = (items, o = {}) => ({ items, total: items.length, page: 1, page_size: 6, pages: items.length ? 1 : 0, ...o });
const payment = (o = {}) => ({
  id: 'pay-1', kind: 'confirm_payment', trip: { id: 'trip-1', name: 'Goa Getaway', cover_id: 'cover-beach' }, other: BOB,
  amount_minor: 50_000, currency: 'INR', payment_method: 'upi', created_at: new Date().toISOString(), url: '/trips/trip-1/settlements', ...o,
});
const actionsOf = (o = {}) => ({ total: 0, invitations: [], confirm_payments: [], awaiting_response: [], ...o });

beforeEach(() => {
  vi.clearAllMocks();
  dashboardService.summary.mockReset().mockResolvedValue(summaryOf());
  dashboardService.trips.mockReset().mockResolvedValue(tripsOf([tripOf({ name: 'Goa Getaway' })]));
  dashboardService.activity.mockReset().mockResolvedValue({ items: [] });
  dashboardService.pendingActions.mockReset().mockResolvedValue(actionsOf());
  memberService.mine.mockReset().mockResolvedValue([]);
  settlementService.confirm.mockReset();
});

const card = async (label) => within(await screen.findByRole('region', { name: 'Overview' })).getByText(label).closest('a');

describe('Dashboard header and summary cards', () => {
  it('welcomes the signed-in user by name with the date', async () => {
    renderApp('/dashboard', signedIn);
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome back, Alex!' })).toBeInTheDocument();
    expect(screen.getByText("Here's what's happening with your trips.")).toBeInTheDocument();
    expect(screen.getByText(new RegExp(String(new Date().getFullYear())))).toBeInTheDocument();
    expect(await screen.findByText('3 active trips · 2 upcoming trips · 1 payment to confirm')).toBeInTheDocument();
  });

  it('shows exactly the numbers the server sent', async () => {
    renderApp('/dashboard', signedIn);
    expect(await card('Total trips')).toHaveTextContent('7');
    expect(await card('Active trips')).toHaveTextContent('3');
    expect(await card('Total expenses')).toHaveTextContent('₹1,23,456.50');
    expect(await card('You owe')).toHaveTextContent('₹450.75');
    expect(await card('You’re owed')).toHaveTextContent('₹2,000.00');
    expect(await card('Pending settlements')).toHaveTextContent('5');
    expect(dashboardService.summary).toHaveBeenCalledTimes(1);
  });

  it('never adds currencies together', async () => {
    dashboardService.summary.mockResolvedValue(summaryOf({ finances: [inr(), inr({ currency: 'USD', you_owe_minor: 1_099 })] }));
    renderApp('/dashboard', signedIn);
    const owe = await card('You owe');
    expect(owe).toHaveTextContent('₹450.75');
    expect(owe).toHaveTextContent('$10.99');
  });

  it('shows a skeleton, then an error with a retry that works', async () => {
    dashboardService.summary.mockRejectedValueOnce(apiError(500, 'internal_error', 'Server trouble.'));
    const user = userEvent.setup();
    renderApp('/dashboard', signedIn);
    expect(await screen.findByText("We couldn't load your overview.")).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Overview' })).not.toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Goa Getaway' })).toBeInTheDocument(); // other sections are unaffected
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await card('Total trips')).toHaveTextContent('7');
    expect(screen.queryByText("We couldn't load your overview.")).not.toBeInTheDocument();
  });

  it('keeps the last numbers when a refresh fails', async () => {
    const { store } = renderApp('/dashboard', signedIn);
    await card('Total trips');
    dashboardService.summary.mockRejectedValueOnce(apiError(503, 'x', 'Down.'));
    store.dispatch(remoteDataChanged({ tripIds: [], others: true }));
    expect(await screen.findByText(/Couldn't refresh your overview/)).toBeInTheDocument();
    expect(await card('Total trips')).toHaveTextContent('7');
  });
});

describe('Financial overview', () => {
  it('names each figure and shows the server value', async () => {
    renderApp('/dashboard', signedIn);
    const box = await screen.findByRole('group', { name: 'Totals in INR' });
    const value = (label) => within(box).getByText(label).closest('div').querySelector('dd').textContent;
    expect(value('Total paid')).toBe('₹3,000.00');
    expect(value('Your share')).toBe('₹1,000.00');
    expect(value('You owe')).toBe('₹450.75');
    expect(value('You’re owed')).toBe('₹2,000.00');
    expect(value('Outstanding')).toBe('₹2,450.75');
    expect(value('Settled: you paid')).toBe('₹10.00');
    expect(value('Settled: you received')).toBe('₹20.00');
  });

  it('warns when balances are inconsistent', async () => {
    dashboardService.summary.mockResolvedValue(summaryOf({ balances_consistent: false }));
    renderApp('/dashboard', signedIn);
    expect(await screen.findByText('Some numbers may be off')).toBeInTheDocument();
  });
});

describe('My trips', () => {
  it('shows cards with status, role, spend and my balance', async () => {
    renderApp('/dashboard', signedIn);
    const article = (await screen.findByRole('link', { name: 'Goa Getaway' })).closest('article');
    expect(article).toHaveTextContent('Viewer');
    expect(article).toHaveTextContent('₹5,000.00');
    expect(article).toHaveTextContent('You owe ₹1,250.50');
    expect(screen.getByRole('link', { name: /View all/ })).toHaveAttribute('href', '/trips');
    expect(dashboardService.trips).toHaveBeenCalledWith(expect.objectContaining({ sort: 'recent_activity', page: 1 }));
  });

  it('searches, filters and sorts on the server, and can clear', async () => {
    const user = userEvent.setup();
    renderApp('/dashboard', signedIn);
    await screen.findByRole('link', { name: 'Goa Getaway' });
    dashboardService.trips.mockResolvedValue(tripsOf([]));
    await user.type(screen.getByLabelText('Search trips'), 'nope');
    await user.selectOptions(screen.getByLabelText('Status'), 'completed');
    await user.selectOptions(screen.getByLabelText('Sort by'), 'name');
    await waitFor(() => expect(dashboardService.trips).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'nope', status: 'completed', sort: 'name' })));
    expect(await screen.findByText('No trips match')).toBeInTheDocument();
    dashboardService.trips.mockResolvedValue(tripsOf([tripOf({ name: 'Back again' })]));
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByRole('link', { name: 'Back again' })).toBeInTheDocument();
  });

  it('distinguishes "no trips" from "only archived trips"', async () => {
    dashboardService.trips.mockResolvedValue(tripsOf([]));
    renderApp('/dashboard', signedIn);
    expect(await screen.findByRole('link', { name: 'View archived trips' })).toHaveAttribute('href', '/trips/archived');
  });
});

describe('Pending actions and recent activity', () => {
  it('says so when nothing is pending', async () => {
    renderApp('/dashboard', signedIn);
    expect(await screen.findByText('Nothing is waiting for you.')).toBeInTheDocument();
  });

  it('confirms a payment through the API and refreshes', async () => {
    dashboardService.pendingActions.mockResolvedValueOnce(actionsOf({ total: 1, confirm_payments: [payment()], awaiting_response: [payment({ id: 'pay-2', amount_minor: 700 })] }));
    settlementService.confirm.mockResolvedValue({ id: 'pay-1', status: 'confirmed' });
    const user = userEvent.setup();
    renderApp('/dashboard', signedIn);
    expect(await screen.findByText('Bob Stone says they paid you ₹500.00')).toBeInTheDocument();
    expect(screen.getByText('You told Bob Stone you paid ₹7.00')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Review payment/ })).toHaveAttribute('href', '/trips/trip-1/settlements');
    await user.click(screen.getByRole('button', { name: /Confirm payment/ }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getAllByRole('button').find((b) => /confirm|yes/i.test(b.textContent)));
    await waitFor(() => expect(settlementService.confirm).toHaveBeenCalledWith('trip-1', 'pay-1'));
    await waitFor(() => expect(screen.queryByText('Bob Stone says they paid you ₹500.00')).not.toBeInTheDocument());
    expect(dashboardService.pendingActions).toHaveBeenCalledTimes(2);
    expect(dashboardService.summary).toHaveBeenCalledTimes(2);
  });

  it('shows why a confirmation failed and never claims success', async () => {
    dashboardService.pendingActions.mockResolvedValue(actionsOf({ total: 1, confirm_payments: [payment()] }));
    settlementService.confirm.mockRejectedValue(apiError(409, 'settlement_not_pending', 'This payment was already cancelled.'));
    const user = userEvent.setup();
    renderApp('/dashboard', signedIn);
    await user.click(await screen.findByRole('button', { name: /Confirm payment/ }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getAllByRole('button').find((b) => /confirm|yes/i.test(b.textContent)));
    expect(await screen.findByText('This payment was already cancelled.')).toBeInTheDocument();
    expect(screen.queryByText('Payment confirmed')).not.toBeInTheDocument();
  });

  it('lists recent activity with links', async () => {
    dashboardService.activity.mockResolvedValue({
      items: [{ id: 'a1', action: 'trip_created', actor: BOB, target: null, trip: { id: 'trip-1', name: 'Goa Getaway', cover_id: 'cover-beach' }, details: {}, url: '/trips/trip-1', created_at: new Date().toISOString() }],
    });
    renderApp('/dashboard', signedIn);
    expect(await screen.findByRole('link', { name: /Bob Stone created the trip/ })).toHaveAttribute('href', '/trips/trip-1');
  });

  it('declines an invitation without leaving the dashboard', async () => {
    memberService.mine.mockResolvedValueOnce([
      { id: 'inv-1', role: 'member', expires_at: '2030-01-01T00:00:00Z', trip: makeTrip({ name: 'Ladakh' }), invited_by: BOB },
    ]);
    memberService.declineMine.mockResolvedValue({ message: 'ok' });
    const user = userEvent.setup();
    const { router } = renderApp('/dashboard', signedIn);
    await user.click(await screen.findByRole('button', { name: 'Decline invitation to Ladakh' }));
    await waitFor(() => expect(memberService.declineMine).toHaveBeenCalledWith('inv-1'));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Trip invitations' })).not.toBeInTheDocument());
    expect(router.state.location.pathname).toBe('/dashboard');
  });
});

describe('dashboardSlice', () => {
  it('ignores the response of a superseded request', async () => {
    const store = makeStore(signedInState(testUser));
    let first;
    dashboardService.trips.mockReturnValueOnce(new Promise((r) => (first = r))).mockResolvedValueOnce(tripsOf([tripOf({ id: 'new' })]));
    const slow = store.dispatch(fetchDashboardTrips({ q: 'a' }));
    await store.dispatch(fetchDashboardTrips({ q: 'ab' }));
    first(tripsOf([tripOf({ id: 'old' })]));
    await slow;
    expect(store.getState().dashboard.trips.data.items[0].id).toBe('new');
  });

  it('stays stale when something changes while a request is running', async () => {
    const store = makeStore(signedInState(testUser));
    const running = store.dispatch(fetchSummary());
    store.dispatch(remoteDataChanged({ tripIds: ['t'], others: false }));
    await running;
    expect(store.getState().dashboard.summary.stale).toBe(true);
  });

  it('forgets everything at logout', async () => {
    const store = makeStore(signedInState(testUser));
    await store.dispatch(fetchSummary());
    store.dispatch({ type: 'auth/logout/fulfilled' });
    const { logoutUser } = await import('../features/auth/authSlice');
    store.dispatch(logoutUser.fulfilled({}, 'r'));
    expect(store.getState().dashboard.summary.data).toBeNull();
  });
});
