import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, configure, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiError, renderApp, signedInState, testUser } from '../../test/utils';
import { makeTrip } from '../../test/trips';
import { tripService } from '../../services/tripService';
import { memberService } from '../../services/memberService';
import { settlementService, toSettlementParams } from '../../services/settlementService';
import { makeStore } from '../../app/store';
import { createExpense } from '../../features/expenses/expensesSlice';
import { fetchBalances } from '../../features/settlements/settlementsSlice';
import { usePolling } from '../../hooks/usePolling';
import { describeSettlementEvent, outstandingBetween } from '../../utils/settlements';

// The page is lazy-loaded: allow for the first import under a busy parallel run.
configure({ asyncUtilTimeout: 5000 });

vi.mock('../../services/tripService', () => ({
  tripService: { get: vi.fn(), list: vi.fn(), listArchived: vi.fn(), stats: vi.fn() },
}));
vi.mock('../../services/memberService', () => ({
  memberService: { list: vi.fn(), activity: vi.fn(), mine: vi.fn() },
}));
vi.mock('../../services/settlementService', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    settlementService: {
      balances: vi.fn(),
      suggestions: vi.fn(),
      list: vi.fn(),
      get: vi.fn(),
      create: vi.fn(),
      confirm: vi.fn(),
      reject: vi.fn(),
      cancel: vi.fn(),
    },
  };
});
vi.mock('../../services/authService', () => ({ authService: { refresh: vi.fn(), logout: vi.fn().mockResolvedValue({}) } }));

const signedIn = { preloadedState: signedInState() };
const person = (id, full_name) => ({ id, full_name, avatar_id: null, email: null });
const ME = person(testUser.id, 'Alex Rivera');
const BOB = person('22222222-2222-4222-8222-222222222222', 'Bob Stone');
const CY = person('33333333-3333-4333-8333-333333333333', 'Cy Rao');

function memberRow(user, { role = 'member', paid = 0, share = 0, sPaid = 0, sReceived = 0, out = 0, inc = 0, active = true } = {}) {
  const adjusted = paid - share + sPaid - sReceived;
  return {
    user,
    role: active ? role : null,
    is_active_member: active,
    paid_minor: paid,
    share_minor: share,
    expense_net_minor: paid - share,
    settlements_paid_minor: sPaid,
    settlements_received_minor: sReceived,
    adjusted_minor: adjusted,
    status: adjusted > 0 ? 'gets_back' : adjusted < 0 ? 'owes' : 'settled',
    pending_outgoing_minor: out,
    pending_incoming_minor: inc,
  };
}

function balancesOf(members, { issues = [] } = {}) {
  const outstanding = members.reduce((s, m) => s + (m.adjusted_minor < 0 ? -m.adjusted_minor : 0), 0);
  return {
    trip_id: 'x',
    currency: 'INR',
    generated_at: '2026-12-09T10:00:00Z',
    integrity: { ok: issues.length === 0, checked_expenses: 2, issues },
    summary: {
      expense_count: 2,
      total_expenses_minor: 300_000,
      confirmed_settlement_count: 0,
      confirmed_settled_minor: 0,
      pending_count: 0,
      pending_minor: 0,
      outstanding_minor: outstanding,
      members_settled: members.filter((m) => m.status === 'settled').length,
      people_count: members.length,
      all_settled: outstanding === 0,
    },
    members,
    my_balance: members.find((m) => m.user.id === ME.id) ?? null,
  };
}

// Alex paid ₹3,000 for three: Alex gets back ₹2,000, Bob and Cy owe ₹1,000 each.
const DEFAULT_MEMBERS = () => [
  memberRow(ME, { role: 'admin', paid: 300_000, share: 100_000 }),
  memberRow(BOB, { share: 100_000 }),
  memberRow(CY, { share: 100_000 }),
];
const suggestion = (payer, receiver, amount, pending = 0) => ({
  payer,
  receiver,
  amount_minor: amount,
  pending_minor: pending,
  remaining_minor: amount - pending,
  status: pending === 0 ? 'open' : pending >= amount ? 'awaiting_confirmation' : 'partly_reported',
  payer_is_active_member: true,
  receiver_is_active_member: true,
});
const suggestionsOf = (items) => ({ trip_id: 'x', currency: 'INR', generated_at: '2026-12-09T10:00:00Z', algorithm: 'greedy-v1', items, all_settled: !items.length });

let sseq = 0;
function settlementOf(overrides = {}) {
  sseq += 1;
  return {
    id: `55555555-0000-4000-8000-${String(sseq).padStart(12, '0')}`,
    trip_id: 'x',
    payer: BOB,
    receiver: ME,
    amount_minor: 100_000,
    currency: 'INR',
    status: 'pending',
    display_status: 'pending',
    payment_method: 'upi',
    reference: 'UTR123',
    note: null,
    created_by: BOB,
    recorded_by_receiver: false,
    created_at: '2026-12-09T10:00:00Z',
    updated_at: '2026-12-09T10:00:00Z',
    confirmed_by: null,
    confirmed_at: null,
    rejected_by: null,
    rejected_at: null,
    rejection_reason: null,
    cancelled_by: null,
    cancelled_at: null,
    cancellation_reason: null,
    version: 1,
    can_confirm: true,
    can_reject: true,
    can_cancel: false,
    can_reverse: false,
    ...overrides,
  };
}
const listOf = (items, extra = {}) => ({ items, total: items.length, page: 1, page_size: 10, pages: items.length ? 1 : 0, awaiting_my_confirmation: 0, ...extra });

let trip;
beforeEach(() => {
  vi.clearAllMocks();
  trip = makeTrip({ name: 'Goa Getaway', member_count: 3 });
  tripService.get.mockResolvedValue(trip);
  memberService.list.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 100, pages: 0 });
  memberService.activity.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 30, pages: 0 });
  settlementService.balances.mockResolvedValue(balancesOf(DEFAULT_MEMBERS()));
  settlementService.suggestions.mockResolvedValue(suggestionsOf([]));
  settlementService.list.mockResolvedValue(listOf([]));
});

const url = (search = '') => `/trips/${trip.id}/settlements${search}`;

describe('Settlements tab', () => {
  it('is a real tab and shows the server balances with Owes / Gets back / Settled', async () => {
    settlementService.balances.mockResolvedValue(
      balancesOf([...DEFAULT_MEMBERS().slice(0, 2), memberRow(CY, { share: 100_000, sPaid: 100_000 })].map((m, i) => (i === 0 ? { ...m, adjusted_minor: 100_000, status: 'gets_back' } : m))),
    );
    renderApp(url(), signedIn);
    const cards = await screen.findByRole('list', { name: 'Member balances' });
    const tabs = screen.getByRole('navigation', { name: 'Trip sections' });
    expect(within(tabs).getByRole('link', { name: 'Settlements' })).toHaveAttribute('aria-current', 'page');

    const mine = within(cards).getByTestId(`balance-${ME.id}`);
    expect(mine).toHaveTextContent('Alex Rivera(you)');
    expect(mine).toHaveTextContent('+₹1,000.00');
    expect(mine).toHaveTextContent('Gets back');
    expect(mine).toHaveTextContent('Paid₹3,000.00');
    expect(mine).toHaveTextContent('Share₹1,000.00');
    expect(mine).toHaveTextContent('Net₹2,000.00');
    const bob = within(cards).getByTestId(`balance-${BOB.id}`);
    expect(bob).toHaveTextContent('−₹1,000.00');
    expect(bob).toHaveTextContent('Owes');
    expect(bob.querySelector('.text-rose-700')).not.toBeNull();
    const cy = within(cards).getByTestId(`balance-${CY.id}`);
    expect(cy).toHaveTextContent('Settled');
    expect(cy).toHaveTextContent('Paid back ₹1,000.00');
    expect(screen.getByRole('region', { name: 'Balance summary' })).toHaveTextContent('Still to settle₹1,000.00');
    expect(screen.getByText(/doesn’t move money and can’t check bank, UPI or cash transfers/)).toBeInTheDocument();
  });

  it('shows an empty state when there is nothing to settle', async () => {
    const zero = [memberRow(ME, { role: 'admin' }), memberRow(BOB)];
    settlementService.balances.mockResolvedValue({ ...balancesOf(zero), summary: { ...balancesOf(zero).summary, expense_count: 0 } });
    renderApp(url(), signedIn);
    expect(await screen.findByText('Nothing to settle yet')).toBeInTheDocument();
    expect(screen.getByText('No payments yet')).toBeInTheDocument();
  });

  it('shows an error with a retry when balances fail to load', async () => {
    settlementService.balances.mockRejectedValueOnce(apiError(500, 'internal_error', 'Something went wrong on our side.'));
    const user = userEvent.setup();
    renderApp(url(), signedIn);
    expect(await screen.findByText("We couldn't load balances")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('list', { name: 'Member balances' })).toBeInTheDocument();
  });

  it('flags inconsistent balances, pauses suggestions and payments, and links to the expense', async () => {
    settlementService.balances.mockResolvedValue(
      balancesOf(DEFAULT_MEMBERS(), {
        issues: [{ code: 'split_stale', message: 'The expense changed after its split was calculated.', expense_id: 'e-1', expense_title: 'Hotel' }],
      }),
    );
    settlementService.suggestions.mockRejectedValue(apiError(409, 'balances_inconsistent', 'Balances can’t be trusted right now.'));
    renderApp(url(), signedIn);
    expect(await screen.findByText('Balances need attention')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Hotel' })).toHaveAttribute('href', `/trips/${trip.id}/expenses/e-1`);
    expect(screen.getByText('Suggestions are paused until the balances above are fixed.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Record payment' })).toBeDisabled();
  });

  it('records a suggested payment: prefilled, reviewed, sent once with an idempotency key, then refetched', async () => {
    settlementService.balances.mockResolvedValue(
      balancesOf([memberRow(ME, { role: 'admin', share: 150_000 }), memberRow(BOB, { paid: 300_000, share: 150_000 })]),
    );
    settlementService.suggestions.mockResolvedValue(suggestionsOf([suggestion(ME, BOB, 150_000)]));
    settlementService.create.mockResolvedValue(settlementOf({ payer: ME, receiver: BOB, amount_minor: 150_000 }));
    const user = userEvent.setup();
    renderApp(url(), signedIn);
    const list = await screen.findByRole('list', { name: 'Suggested payments' });
    expect(list).toHaveTextContent('You');
    expect(list).toHaveTextContent('Bob Stone');
    expect(list).toHaveTextContent('₹1,500.00');
    await user.click(within(list).getByRole('button', { name: 'Record payment' }));

    const dialog = await screen.findByRole('dialog', { name: 'Record a payment' });
    expect(within(dialog).getByLabelText('Who did you pay?')).toHaveValue(BOB.id);
    expect(within(dialog).getByLabelText('Amount (INR)')).toHaveValue('1500');
    expect(within(dialog).getByText('Up to ₹1,500.00 is outstanding between you two.')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Reference (optional)'), 'UTR-99');
    await user.click(within(dialog).getByRole('button', { name: 'Review' }));

    const review = await screen.findByRole('dialog', { name: 'Check the payment' });
    expect(review).toHaveTextContent('Bob Stone will be asked to confirm they received it');
    expect(settlementService.create).not.toHaveBeenCalled(); // nothing saved before confirming
    const callsBefore = settlementService.balances.mock.calls.length;
    await user.click(within(review).getByRole('button', { name: 'Report payment' }));

    await waitFor(() => expect(settlementService.create).toHaveBeenCalledTimes(1));
    const [tripId, payload, key] = settlementService.create.mock.calls[0];
    expect(tripId).toBe(trip.id);
    expect(payload).toEqual({
      payer_id: ME.id,
      receiver_id: BOB.id,
      amount_minor: 150_000,
      payment_method: 'upi',
      reference: 'UTR-99',
      note: null,
    });
    expect(Number.isInteger(payload.amount_minor)).toBe(true);
    expect(key).toMatch(/.{8,}/);
    expect(await screen.findByText('Payment reported')).toBeInTheDocument();
    await waitFor(() => expect(settlementService.balances.mock.calls.length).toBeGreaterThan(callsBefore));
  });

  it('validates the amount before reviewing and shows server errors', async () => {
    settlementService.create.mockRejectedValueOnce(
      apiError(422, 'amount_exceeds_balance', 'The most you can record is ₹500.00.', [{ field: 'amount_minor', message: 'The most you can record is ₹500.00.' }]),
    );
    const user = userEvent.setup();
    renderApp(url(), signedIn);
    await user.click(await screen.findByRole('button', { name: 'Record payment' }));
    const dialog = await screen.findByRole('dialog', { name: 'Record a payment' });
    await user.click(within(dialog).getByRole('radio', { name: 'I received money' }));
    await user.selectOptions(within(dialog).getByLabelText('Who paid you?'), BOB.id);
    const amount = within(dialog).getByLabelText('Amount (INR)');
    await user.type(amount, '12.345');
    await user.click(within(dialog).getByRole('button', { name: 'Review' }));
    expect(within(dialog).getByText('Use at most 2 decimal places')).toBeInTheDocument();
    await user.clear(amount);
    await user.type(amount, '1000.01');
    await user.click(within(dialog).getByRole('button', { name: 'Review' }));
    expect(within(dialog).getByText('The most you can record here is ₹1,000.00')).toBeInTheDocument();
    await user.clear(amount);
    await user.type(amount, '700');
    await user.click(within(dialog).getByRole('button', { name: 'Review' }));
    const review = await screen.findByRole('dialog', { name: 'Check the payment' });
    expect(review).toHaveTextContent('This counts as confirmed straight away');
    await user.click(within(review).getByRole('button', { name: 'Record payment' }));
    const back = await screen.findByRole('dialog', { name: 'Record a payment' });
    expect(within(back).getAllByText('The most you can record is ₹500.00.').length).toBeGreaterThan(0);
    expect(settlementService.create.mock.calls[0][1]).toMatchObject({ payer_id: BOB.id, receiver_id: ME.id, amount_minor: 70_000 });
  });

  it('confirms an incoming payment after a confirmation step', async () => {
    const pending = settlementOf();
    settlementService.list.mockImplementation((_trip, query) =>
      Promise.resolve(query?.receiverId ? listOf([pending]) : listOf([pending], { awaiting_my_confirmation: 1 })),
    );
    settlementService.confirm.mockResolvedValue({ ...pending, status: 'confirmed', display_status: 'confirmed', can_confirm: false, can_reject: false });
    const user = userEvent.setup();
    renderApp(url(), signedIn);
    const waiting = await screen.findByRole('list', { name: 'Payments waiting for your confirmation' });
    expect(waiting).toHaveTextContent('Bob Stone');
    expect(waiting).toHaveTextContent('₹1,000.00');
    expect(waiting).toHaveTextContent('Awaiting confirmation');
    await user.click(within(waiting).getByRole('button', { name: 'Confirm received' }));
    const dialog = await screen.findByRole('dialog', { name: 'Confirm you received this payment?' });
    expect(settlementService.confirm).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Yes, I received it' }));
    await waitFor(() => expect(settlementService.confirm).toHaveBeenCalledWith(trip.id, pending.id));
    expect(await screen.findByText('Payment confirmed')).toBeInTheDocument();
  });

  it('needs a reason to reject, and reports when someone else acted first', async () => {
    const pending = settlementOf();
    settlementService.list.mockResolvedValue(listOf([pending]));
    settlementService.reject.mockRejectedValueOnce(apiError(409, 'settlement_not_pending', 'This payment was cancelled.'));
    const user = userEvent.setup();
    renderApp(url(), signedIn);
    const waiting = await screen.findByRole('list', { name: 'Payments waiting for your confirmation' });
    await user.click(within(waiting).getByRole('button', { name: 'Reject' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reject this payment?' });
    await user.click(within(dialog).getByRole('button', { name: 'Reject payment' }));
    expect(within(dialog).getByText('Give a reason (at least 3 characters)')).toBeInTheDocument();
    expect(settlementService.reject).not.toHaveBeenCalled();
    await user.type(within(dialog).getByLabelText('Why are you rejecting it?'), 'Not received yet');
    await user.click(within(dialog).getByRole('button', { name: 'Reject payment' }));
    await waitFor(() => expect(settlementService.reject).toHaveBeenCalledWith(trip.id, pending.id, 'Not received yet'));
    expect(await screen.findByText('Already changed')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Reject this payment?' })).not.toBeInTheDocument();
  });

  it('is read-only for viewers', async () => {
    trip = makeTrip({ name: 'Goa Getaway', role: 'viewer' });
    tripService.get.mockResolvedValue(trip);
    settlementService.suggestions.mockResolvedValue(suggestionsOf([suggestion(BOB, ME, 100_000)]));
    settlementService.list.mockResolvedValue(listOf([settlementOf({ can_confirm: false, can_reject: false })]));
    renderApp(url(), signedIn);
    expect(await screen.findByRole('list', { name: 'Suggested payments' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Record payment' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Record received' })).not.toBeInTheDocument();
    const history = await screen.findByRole('list', { name: 'Payment history' });
    expect(within(history).queryByRole('button')).not.toBeInTheDocument();
  });

  it('keeps history filters in the URL and sends them to the server', async () => {
    settlementService.list.mockResolvedValue(
      listOf([settlementOf({ status: 'rejected', display_status: 'rejected', rejection_reason: 'Wrong person', rejected_by: ME, can_confirm: false, can_reject: false })]),
    );
    const user = userEvent.setup();
    const { router } = renderApp(url('?status=rejected&sort=amount_desc'), signedIn);
    const history = await screen.findByRole('list', { name: 'Payment history' });
    expect(history).toHaveTextContent('Rejected by You: Wrong person');
    const historyCalls = () => settlementService.list.mock.calls.filter(([, q]) => !q.receiverId);
    expect(historyCalls().at(-1)[1]).toMatchObject({ statuses: ['rejected'], sort: 'amount_desc', page: 1 });
    await user.selectOptions(screen.getByLabelText('Member'), BOB.id);
    await waitFor(() => expect(router.state.location.search).toContain(`member=${BOB.id}`));
    await waitFor(() => expect(historyCalls().at(-1)[1]).toMatchObject({ memberId: BOB.id, statuses: ['rejected'] }));
    await user.click(screen.getByRole('button', { name: 'Reset filters' }));
    await waitFor(() => expect(router.state.location.search).not.toContain('status='));
  });
});

describe('Settlement data layer', () => {
  it('serialises history filters with repeated status values', () => {
    const params = toSettlementParams({ q: 'utr', memberId: 'm', statuses: ['pending', 'reversed'], dateFrom: '2030-01-01', page: 2, pageSize: 10 });
    expect(params.toString()).toBe('q=utr&member_id=m&status=pending&status=reversed&date_from=2030-01-01&page=2&page_size=10');
  });

  it('marks balances stale after an expense changes', async () => {
    const store = makeStore(signedInState());
    settlementService.balances.mockResolvedValue(balancesOf(DEFAULT_MEMBERS()));
    await store.dispatch(fetchBalances({ tripId: 't1' }));
    expect(store.getState().settlements.byTrip.t1.balances.stale).toBe(false);
    store.dispatch({ type: createExpense.fulfilled.type, payload: { id: 'e1', trip_id: 't1' }, meta: { arg: { tripId: 't1' } } });
    expect(store.getState().settlements.byTrip.t1.balances.stale).toBe(true);
  });

  it('keeps the last balances when a refresh fails', async () => {
    const store = makeStore(signedInState());
    await store.dispatch(fetchBalances({ tripId: 't1' }));
    settlementService.balances.mockRejectedValueOnce(apiError(503, 'unavailable', 'Try again later.'));
    await store.dispatch(fetchBalances({ tripId: 't1', force: true }));
    const entry = store.getState().settlements.byTrip.t1.balances;
    expect(entry.status).toBe('failed');
    expect(entry.data.members).toHaveLength(3);
    expect(entry.error.message).toBe('Try again later.');
  });

  it('computes the outstanding hint from server balances (integers only)', () => {
    const data = balancesOf([memberRow(ME, { share: 50_001, out: 1 }), memberRow(BOB, { paid: 50_001 })]);
    expect(outstandingBetween(data, ME.id, BOB.id)).toBe(50_000);
    expect(outstandingBetween(data, BOB.id, ME.id)).toBe(0);
  });

  it('describes settlement activity', () => {
    const entry = (action) => ({ action, actor: ME, target: BOB, details: { amount_minor: 36_667, currency: 'INR' } });
    expect(describeSettlementEvent(entry('settlement_reported'))).toBe('Alex Rivera reported paying Bob Stone ₹366.67');
    expect(describeSettlementEvent(entry('settlement_confirmed'))).toBe('Alex Rivera confirmed receiving ₹366.67 from Bob Stone');
    expect(describeSettlementEvent(entry('settlement_reversed'))).toContain('reversed a confirmed payment');
    expect(describeSettlementEvent(entry('member_left'))).toBeNull();
  });
});

describe('usePolling', () => {
  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  });

  it('polls while visible, pauses while hidden and refreshes on return', () => {
    vi.useFakeTimers();
    const refresh = vi.fn();
    renderHook(() => usePolling(refresh, 30_000));
    act(() => vi.advanceTimersByTime(30_000));
    expect(refresh).toHaveBeenCalledTimes(1);
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    act(() => vi.advanceTimersByTime(90_000));
    expect(refresh).toHaveBeenCalledTimes(1);
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(refresh).toHaveBeenCalledTimes(2);
    act(() => window.dispatchEvent(new Event('focus')));
    expect(refresh).toHaveBeenCalledTimes(3);
  });
});
