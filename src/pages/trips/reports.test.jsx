import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiError, renderApp, signedInState, testUser } from '../../test/utils';
import { makeTrip, page as pageOf } from '../../test/trips';
import { makeStore } from '../../app/store';
import { api } from '../../services/apiClient';
import { expenseService } from '../../services/expenseService';
import { memberService } from '../../services/memberService';
import { reportService, toParams } from '../../services/reportService';
import { tripService } from '../../services/tripService';
import { fetchReport, selectReport } from '../../features/reports/reportsSlice';
import { sessionExpired } from '../../features/auth/authSlice';
import { remoteDataChanged } from '../../features/realtime/realtimeActions';
import { SERIES, donutSlices, periodText, pointLabel, saveFile } from '../../utils/reports';

vi.mock('../../services/reportService', async (original) => ({
  ...(await original()),
  reportService: { overview: vi.fn(), top: vi.fn(), member: vi.fn(), csv: vi.fn(), pdf: vi.fn() },
}));
vi.mock('../../utils/reports', async (original) => ({ ...(await original()), saveFile: vi.fn() }));
vi.mock('../../services/expenseService', async (original) => ({ ...(await original()), expenseService: { categories: vi.fn(), list: vi.fn(), summary: vi.fn() } }));
vi.mock('../../services/memberService', () => ({ memberService: { list: vi.fn(), mine: vi.fn() } }));
vi.mock('../../services/tripService', () => ({ tripService: { get: vi.fn(), list: vi.fn(), listArchived: vi.fn(), stats: vi.fn() } }));
vi.mock('../../services/authService', () => ({ authService: { refresh: vi.fn(), logout: vi.fn() } }));

vi.setConfig({ testTimeout: 20_000 }); // the first one also loads the chart library

const BOB = { id: '0b7c1a5e-0000-4000-8000-00000000b0b0', full_name: 'Bob Stone', avatar_id: null };
const ME = { id: testUser.id, full_name: testUser.full_name, avatar_id: null };
const GONE = { id: '0b7c1a5e-0000-4000-8000-00000000dead', full_name: 'Gina Gone', avatar_id: null };
const FOOD = { id: 'food_dining', name: 'Food & Dining', icon: 'utensils', sort_order: 10 };
const STAY = { id: 'accommodation', name: 'Accommodation', icon: 'bed-double', sort_order: 20 };
const trip = makeTrip({ name: 'Goa Getaway', estimated_budget: '1000.00' });
const other = makeTrip({ name: 'Manali' });

const member = (user, o = {}) => ({
  user, role: 'member', is_active_member: true, paid_minor: 0, paid_percent_bp: 0, share_minor: 0, share_percent_bp: 0, net_minor: 0, paid_count: 0,
  participated_count: 1, settlements_paid_minor: 0, settlements_received_minor: 0, outstanding_minor: 0, status: 'settled', ...o,
});
const point = (start, total_minor, expense_count, o = {}) => ({ start, end: start, total_minor, expense_count, average_expense_minor: expense_count ? total_minor : null, is_high: false, ...o });
const scope = (o = {}) => ({
  trip_id: trip.id, currency: 'INR', period: { preset: 'all', date_from: null, date_to: null, timezone: 'UTC' }, filtered: false, generated_at: '2026-12-10T10:00:00Z', ...o,
});
const overview = (o = {}) => ({
  scope: scope(),
  summary: {
    total_expenses_minor: 123_456, expense_count: 3, average_expense_minor: 41_152, largest_expense_minor: 90_001, smallest_expense_minor: 10_050,
    total_paid_minor: 123_456, total_allocated_minor: 123_456, payer_count: 2,
  },
  categories: [
    { category: STAY, total_minor: 90_001, expense_count: 1, percent_bp: 7290 },
    { category: FOOD, total_minor: 33_455, expense_count: 2, percent_bp: 2710 },
  ],
  members: [
    member(ME, { role: 'admin', paid_minor: 100_000, paid_percent_bp: 8100, share_minor: 61_728, share_percent_bp: 5000, net_minor: 38_272, settlements_received_minor: 8_272, outstanding_minor: 30_000, status: 'gets_back' }),
    member(BOB, { paid_minor: 23_456, paid_percent_bp: 1900, share_minor: 61_728, share_percent_bp: 5000, net_minor: -38_272, settlements_paid_minor: 8_272, outstanding_minor: -30_000, status: 'owes' }),
  ],
  trend: {
    granularity: 'day', available: ['day', 'week'], points: [point('2026-12-01', 33_455, 2), point('2026-12-02', 0, 0), point('2026-12-03', 90_001, 1, { is_high: true })],
    average_per_period_minor: 41_152, highest: point('2026-12-03', 90_001, 1),
  },
  budget: { status: 'over', budget_minor: 100_000, actual_minor: 123_456, remaining_minor: -23_456, over_minor: 23_456, utilization_bp: 12_345, selected_minor: 123_456 },
  check: { ok: true, unreconciled_expenses: 0, other_currency_expenses: 0, balances_ok: true },
  ...o,
});
const withBudget = (o) => overview({ budget: { status: 'under', budget_minor: 200_000, actual_minor: 123_456, remaining_minor: 76_544, over_minor: 0, utilization_bp: 6172, selected_minor: 123_456, ...o } });
const emptyOverview = (filtered = false) =>
  overview({
    scope: scope({ filtered }),
    summary: { total_expenses_minor: 0, expense_count: 0, average_expense_minor: null, largest_expense_minor: null, smallest_expense_minor: null, total_paid_minor: 0, total_allocated_minor: 0, payer_count: 0 },
    categories: [], members: [member(ME)], trend: { granularity: 'day', available: ['day'], points: [], average_per_period_minor: null, highest: null },
  });
const expense = (id, title, amount_minor) => ({
  id, title, category: FOOD, amount_minor, expense_date: '2026-12-03', payers: [{ user: BOB, amount_minor }], participants: [{ user: ME, share_minor: amount_minor }], created_by: BOB,
});
const topOf = (items, o = {}) => ({ scope: scope(), items, total: items.length, page: 1, page_size: 5, pages: items.length ? 1 : 0, ...o });
const open = (search = '') => renderApp(`/trips/${trip.id}/reports${search}`, { preloadedState: signedInState() });
const loaded = () => screen.findByRole('region', { name: 'Summary' });
const asked = () => reportService.overview.mock.lastCall[1];
const row = (table, name) => within(screen.getByRole('table', { name: table })).getByText(name).closest('tr');

beforeEach(() => {
  [reportService, expenseService, memberService, tripService].forEach((s) => Object.values(s).forEach((fn) => fn.mockReset()));
  saveFile.mockReset();
  tripService.get.mockResolvedValue(trip);
  tripService.list.mockResolvedValue(pageOf([trip, other]));
  tripService.listArchived.mockResolvedValue(pageOf([makeTrip({ name: 'Old one', status: 'archived' })]));
  expenseService.categories.mockResolvedValue({ items: [FOOD, STAY] });
  memberService.list.mockResolvedValue({ items: [{ id: 'm1', user: ME, role: 'admin', is_me: true }, { id: 'm2', user: BOB, role: 'member', is_me: false }], total: 2, page: 1, page_size: 50, pages: 1 });
  reportService.overview.mockResolvedValue(overview());
  reportService.top.mockResolvedValue(topOf([expense('e1', 'Hotel', 90_001), expense('e2', 'Dinner', 20_000)]));
});

describe('Reports page', () => {
  it('shows the server’s numbers, exactly', async () => {
    open();
    const summary = await loaded();
    expect(screen.getByRole('heading', { level: 2, name: 'Reports & Analytics' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reports' })).toHaveAttribute('aria-current', 'page');
    const stat = (label) => within(summary).getByText(label).parentElement;
    expect(stat('Total Expenses')).toHaveTextContent('₹1,234.563 expenses');
    expect(stat('Average Expense')).toHaveTextContent('₹411.52');
    expect(stat('Total Members Paid')).toHaveTextContent('₹1,234.56by 2 people');
    expect(stat('Budget Remaining')).toHaveTextContent('-₹234.56Over budget by ₹234.56');
    expect(stat('Largest expense')).toHaveTextContent('₹900.01');
    expect(stat('Smallest expense')).toHaveTextContent('₹100.50');

    expect(row('Spending by category', 'Accommodation')).toHaveTextContent('72.9%');
    expect(row('Spending by category', 'Accommodation')).toHaveTextContent('₹900.01');
    expect(within(screen.getByRole('table', { name: 'Spending by category' })).getAllByRole('row')).toHaveLength(3);

    const bob = row('Member spending', 'Bob Stone');
    for (const text of ['₹234.56', '19%', '₹617.28', '50%', '-₹382.72', '₹82.72', 'Owes ₹300.00']) expect(bob).toHaveTextContent(text);
    expect(row('Member spending', ME.full_name)).toHaveTextContent('Gets back ₹300.00');
    expect(screen.getByRole('region', { name: 'Budget and actual spending' })).toHaveTextContent('Over budget by ₹234.56');
    expect(screen.getByText('123.45%')).toBeInTheDocument();
  });

  it('draws charts, with the same numbers as tables', async () => {
    const { container } = open();
    await loaded();
    expect(screen.getByRole('group', { name: 'Spending by category, donut chart' })).toBeInTheDocument();
    await waitFor(() => expect(container.querySelectorAll('.recharts-pie-sector')).toHaveLength(2));
    expect(container.querySelectorAll('.recharts-bar').length).toBe(3); // paid, share, trend
    const trend = screen.getByRole('table', { name: 'Spending per day', hidden: true });
    expect(within(trend).getAllByRole('row', { hidden: true })).toHaveLength(3); // the quiet day isn't listed
    expect(trend).toHaveTextContent('High');
    expect(screen.getByRole('button', { name: 'Month' })).toBeDisabled();
  });

  it('asks the server for another grouping', async () => {
    open();
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: 'Week' }));
    await waitFor(() => expect(asked()).toMatchObject({ granularity: 'week' }));
  });

  it.each([
    ['not_set', { budget_minor: null, remaining_minor: null, utilization_bp: null }, 'This trip has no budget yet'],
    ['zero', { budget_minor: 0, remaining_minor: -123_456, over_minor: 123_456, utilization_bp: null }, 'The budget is zero'],
    ['under', {}, '₹765.44'],
    ['exact', { budget_minor: 123_456, remaining_minor: 0, utilization_bp: 10_000 }, 'The budget is fully used'],
  ])('budget: %s', async (status, changes, text) => {
    reportService.overview.mockResolvedValue(withBudget({ status, ...changes }));
    open();
    await loaded();
    expect(screen.getByRole('region', { name: 'Budget and actual spending' })).toHaveTextContent(text);
    expect(within(screen.getByRole('region', { name: 'Budget and actual spending' })).queryByText(/NaN|Infinity|undefined/)).not.toBeInTheDocument();
  });

  it('lists the largest expenses, sorted by the server, linking to each', async () => {
    open();
    await loaded();
    expect(await screen.findByRole('link', { name: /Hotel/ })).toHaveAttribute('href', `/trips/${trip.id}/expenses/e1`);
    await userEvent.selectOptions(screen.getByLabelText('Sort expenses'), 'oldest');
    await waitFor(() => expect(reportService.top.mock.lastCall[1]).toMatchObject({ sort: 'oldest', page: 1, pageSize: 5 }));
  });

  it('moves to the last page when the one shown is gone', async () => {
    reportService.top.mockImplementation((_, q) => Promise.resolve(q.page > 1 ? topOf([], { total: 2, page: q.page, pages: 1 }) : topOf([expense('e1', 'Hotel', 1)])));
    open('?page=4');
    expect(await screen.findByRole('link', { name: /Hotel/ })).toBeInTheDocument();
  });

  it('opens one person’s report', async () => {
    reportService.member.mockResolvedValue({
      scope: scope(), member: overview().members[1],
      categories: [{ category: FOOD, share_minor: 20_000, paid_minor: 23_456, expense_count: 2, percent_bp: 3240 }],
      contributions: [{ expense_id: 'e2', title: 'Dinner', category: FOOD, expense_date: '2026-12-03', amount_minor: 20_000, paid_minor: 20_000, share_minor: 10_000, net_minor: 10_000 }],
      contributions_total: 1, page: 1, page_size: 10, pages: 1,
      settlements: [{ id: 's1', payer: BOB, receiver: ME, amount_minor: 8_272, payment_method: 'upi', confirmed_at: '2026-12-05T10:00:00Z' }], settlements_total: 1,
    });
    open('?category=food_dining');
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: 'View Bob Stone’s report' }));
    const dialog = await screen.findByRole('dialog', { name: 'Bob Stone’s report' });
    expect(await within(dialog).findByText('32.4% of their share · paid ₹234.56')).toBeInTheDocument();
    expect(dialog).toHaveTextContent('Paid ₹200.00 · Share ₹100.00');
    expect(dialog).toHaveTextContent('To Alex Rivera');
    expect(reportService.member).toHaveBeenCalledWith(trip.id, expect.objectContaining({ userId: BOB.id, categories: ['food_dining'] }));
  });

  it('says so when that person is no longer on the trip', async () => {
    reportService.member.mockRejectedValue(apiError(404, 'member_not_found', "This person isn't on this trip."));
    open();
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: 'View Bob Stone’s report' }));
    expect(await screen.findByText('Not on this trip any more')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Goa Getaway', hidden: true })).toBeInTheDocument();
  });

  it('keeps former members in the numbers, marked', async () => {
    reportService.overview.mockResolvedValue(overview({ members: [...overview().members, member(GONE, { role: null, is_active_member: false, paid_minor: 5 })] }));
    open();
    await loaded();
    expect(row('Member spending', 'Gina Gone')).toHaveTextContent('Left the trip');
  });

  it('points out data that doesn’t add up', async () => {
    reportService.overview.mockResolvedValue(overview({ check: { ok: false, unreconciled_expenses: 1, other_currency_expenses: 2, balances_ok: false } }));
    open();
    expect(await screen.findByText('Some numbers need attention')).toBeInTheDocument();
    expect(screen.getByText(/2 expenses in another currency left out/)).toBeInTheDocument();
  });
});

describe('Filters', () => {
  it('dates and filters go to the server and into the address', async () => {
    const { router } = open();
    await loaded();
    expect(asked()).toMatchObject({ period: 'all', granularity: 'auto' });
    await userEvent.selectOptions(screen.getByLabelText('Date range'), 'last_7_days');
    await userEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Accommodation' }));
    await userEvent.click(screen.getByRole('button', { name: 'Food & Dining' }));
    await userEvent.selectOptions(screen.getByLabelText('Paid by'), BOB.id);
    await userEvent.selectOptions(screen.getByLabelText('Shared by'), ME.id);
    await userEvent.type(screen.getByLabelText('Minimum amount'), '10.50');
    await waitFor(() =>
      expect(asked()).toMatchObject({ period: 'last_7_days', categories: ['accommodation', 'food_dining'], paidBy: BOB.id, participant: ME.id, min: 1050 }),
    );
    expect(reportService.top.mock.lastCall[1]).toMatchObject({ min: 1050, paidBy: BOB.id });
    expect(router.state.location.search).toContain('min=10.50');
    await userEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    await waitFor(() => expect(asked()).toEqual({ period: 'all', granularity: 'auto' }));
    expect(router.state.location.search).toBe('');
  });

  it('a custom range needs two dates in order', async () => {
    open();
    await loaded();
    await userEvent.selectOptions(screen.getByLabelText('Date range'), 'custom');
    const calls = reportService.overview.mock.calls.length;
    const form = screen.getByRole('form', { name: 'Custom date range' });
    const [from, to] = [within(form).getByLabelText('Start date'), within(form).getByLabelText('End date')];
    const apply = within(form).getByRole('button', { name: 'Apply' });
    await userEvent.click(apply);
    expect(within(form).getByRole('alert')).toHaveTextContent('Choose a start and an end date');
    await userEvent.type(from, '2026-12-05');
    await userEvent.type(to, '2026-12-01');
    await userEvent.click(apply);
    expect(within(form).getByRole('alert')).toHaveTextContent('before the start date');
    expect(reportService.overview.mock.calls).toHaveLength(calls);
    await userEvent.clear(to);
    await userEvent.type(to, '2026-12-08');
    await userEvent.click(apply);
    await waitFor(() => expect(asked()).toMatchObject({ period: 'custom', dateFrom: '2026-12-05', dateTo: '2026-12-08' }));
    await userEvent.click(within(screen.getByRole('form')).getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(asked()).toMatchObject({ period: 'all' }));
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
  });

  it('always says which dates are shown', async () => {
    reportService.overview.mockResolvedValue(
      overview({ scope: scope({ filtered: true, period: { preset: 'last_7_days', date_from: '2026-12-04', date_to: '2026-12-10', timezone: 'UTC' } }) }),
    );
    open(`?period=last_7_days&category=accommodation&paid_by=${BOB.id}&max=50`);
    await loaded();
    const line = screen.getByText(/^Showing/);
    expect(line).toHaveTextContent(/Last 7 days \(.*10.*\)/);
    expect(line).toHaveTextContent('Accommodation · paid by Bob Stone · up to ₹50.00');
  });

  it.each([
    ['?min=abc', 'Enter a valid amount, like 1250 or 1250.50'],
    ['?min=100&max=50', 'Must be at least the minimum'],
  ])('explains amounts that can’t be used: %s', async (search, message) => {
    open(search);
    await loaded();
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(asked().max).toBeUndefined();
  });

  it('ignores nonsense in the address', async () => {
    open('?period=forever&category=DROP+TABLE&paid_by=me&by=hour&sort=x&page=-2');
    await loaded();
    expect(asked()).toEqual({ period: 'all', granularity: 'auto' });
  });

  it('switches trips, keeping the dates only', async () => {
    const { router } = open('?period=this_month&category=food_dining');
    await loaded();
    const select = screen.getByLabelText('Trip');
    await within(select).findByRole('option', { name: 'Old one (archived)' });
    tripService.get.mockResolvedValue(other);
    await userEvent.selectOptions(select, other.id);
    await waitFor(() => expect(router.state.location.pathname).toBe(`/trips/${other.id}/reports`));
    expect(router.state.location.search).toBe('?period=this_month');
    await waitFor(() => expect(reportService.overview).toHaveBeenCalledWith(other.id, expect.objectContaining({ period: 'this_month' })));
  });
});

describe('Nothing to show, and errors', () => {
  it('a trip without expenses', async () => {
    reportService.overview.mockResolvedValue(emptyOverview());
    open();
    expect(await screen.findByText('No expenses yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add an expense' })).toHaveAttribute('href', `/trips/${trip.id}/expenses/new`);
    expect(screen.queryByRole('table', { name: 'Spending by category' })).not.toBeInTheDocument();
  });

  it('viewers aren’t offered what they can’t do, but may export', async () => {
    tripService.get.mockResolvedValue({ ...trip, my_role: 'viewer', permissions: makeTrip({ role: 'viewer' }).permissions });
    reportService.overview.mockResolvedValue(emptyOverview());
    open();
    expect(await screen.findByText('No expenses yet')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Add an expense' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export PDF' })).toBeEnabled();
  });

  it('filters that match nothing', async () => {
    reportService.overview.mockImplementation((_, q) => Promise.resolve(q.period === 'today' ? emptyOverview(true) : overview()));
    open('?period=today');
    await userEvent.click(within((await screen.findByText('No expenses match')).parentElement).getByRole('button', { name: 'Show everything' }));
    expect(await screen.findByRole('table', { name: 'Spending by category' })).toBeInTheDocument();
  });

  it('loading, then failing, then trying again', async () => {
    let fail;
    reportService.overview.mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)));
    open();
    expect(await screen.findByRole('status', { name: 'Loading report' })).toBeInTheDocument();
    fail(new Error('Network Error'));
    expect(await screen.findByText('We couldn’t load this report')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export PDF' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await loaded();
  });

  it('never leaves old numbers under new filters that failed', async () => {
    open();
    await loaded();
    reportService.overview.mockRejectedValue(apiError(500, 'server_error', 'Oops'));
    await userEvent.selectOptions(screen.getByLabelText('Date range'), 'today');
    expect(await screen.findByText('We couldn’t load this report')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Summary' })).not.toBeInTheDocument();
  });

  it('filters the server refuses can be reset', async () => {
    reportService.overview.mockImplementation((_, q) =>
      q.period === 'custom' ? Promise.reject(apiError(422, 'validation_error', "The end date can't be before the start date.")) : Promise.resolve(overview()),
    );
    open('?period=custom&from=2026-12-09&to=2026-12-01');
    const alert = (await screen.findByText('These filters can’t be used')).closest('[role=alert]');
    await userEvent.click(within(alert).getByRole('button', { name: 'Reset filters' }));
    await loaded();
  });

  it('losing access shows the trip as gone', async () => {
    open();
    await loaded();
    tripService.get.mockRejectedValue(apiError(404, 'trip_not_found', 'Trip not found.'));
    reportService.overview.mockRejectedValue(apiError(404, 'trip_not_found', 'Trip not found.'));
    await userEvent.selectOptions(screen.getByLabelText('Date range'), 'today');
    expect(await screen.findByText('Trip not found')).toBeInTheDocument();
  });
});

describe('Live updates', () => {
  it('reloads when this trip changed, and keeps the numbers if that fails', async () => {
    const { store } = open();
    await loaded();
    const calls = reportService.overview.mock.calls.length;
    act(() => void store.dispatch(remoteDataChanged({ tripIds: [other.id] })));
    expect(reportService.overview.mock.calls).toHaveLength(calls);
    reportService.overview.mockResolvedValue(overview({ summary: { ...overview().summary, total_expenses_minor: 999_900 } }));
    act(() => void store.dispatch(remoteDataChanged({ tripIds: [trip.id] })));
    expect((await screen.findAllByText('₹9,999.00')).length).toBeGreaterThan(0);
    reportService.overview.mockRejectedValue(new Error('offline'));
    act(() => void store.dispatch(remoteDataChanged({ tripIds: [trip.id] })));
    expect(await screen.findByText('Couldn’t refresh')).toBeInTheDocument();
    expect(screen.getAllByText('₹9,999.00').length).toBeGreaterThan(0);
  });

  it('a slow old answer never replaces a newer one; signing out forgets everything', async () => {
    const store = makeStore(signedInState());
    let slow;
    reportService.overview.mockImplementationOnce(() => new Promise((resolve) => (slow = resolve)));
    const first = store.dispatch(fetchReport({ tripId: trip.id, part: 'overview', query: { period: 'all' } }));
    await store.dispatch(fetchReport({ tripId: trip.id, part: 'overview', query: { period: 'today' } }));
    slow(emptyOverview());
    await first;
    expect(selectReport(trip.id, 'overview')(store.getState()).data.summary.expense_count).toBe(3);
    store.dispatch(sessionExpired());
    expect(store.getState().reports).toEqual({});
  });
});

describe('Exports', () => {
  it('PDF: with the filters in use', async () => {
    const file = { blob: new Blob(['x']), name: 'Tripzy_Trip_Report_Goa_2026-12-10.pdf' };
    reportService.pdf.mockResolvedValue(file);
    open('?period=this_month&category=food_dining');
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: 'Export PDF' }));
    expect(await screen.findByText('Report downloaded')).toBeInTheDocument();
    expect(saveFile).toHaveBeenCalledWith(file);
    expect(reportService.pdf).toHaveBeenCalledWith(trip.id, expect.objectContaining({ period: 'this_month', categories: ['food_dining'] }));
  });

  it('CSV: any of five tables, one at a time', async () => {
    let finish;
    reportService.csv.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    open('?min=5');
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    const dialog = screen.getByRole('dialog', { name: 'Export CSV' });
    const choices = within(within(dialog).getByRole('list')).getAllByRole('button');
    expect(choices).toHaveLength(5);
    await userEvent.click(choices[3]);
    choices.forEach((b) => expect(b).toBeDisabled());
    expect(reportService.csv).toHaveBeenCalledWith(trip.id, expect.objectContaining({ min: 500 }), 'members');
    finish({ blob: new Blob(['x']), name: 'a.csv' });
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(saveFile).toHaveBeenCalledTimes(1);
  });

  it('a failed export says why and saves nothing', async () => {
    reportService.pdf.mockRejectedValue(apiError(422, 'export_too_large', 'An export can hold at most 20,000 expenses.'));
    open();
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: 'Export PDF' }));
    expect(await screen.findByText('An export can hold at most 20,000 expenses.')).toBeInTheDocument();
    expect(saveFile).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Export PDF' })).toBeEnabled();
  });
});

describe('Report service', () => {
  it('builds the address the API expects', async () => {
    const { reportService: real } = await vi.importActual('../../services/reportService');
    expect(toParams({ period: 'today', dateFrom: '2026-01-01', categories: ['a', 'b'], min: 0 }).toString()).toMatch(/^period=today&timezone=[^&]+&category=a&category=b&min_amount_minor=0$/);
    const get = vi.spyOn(api, 'get').mockResolvedValue({ data: 'BLOB', headers: { 'content-disposition': 'attachment; filename="Tripzy_x.csv"' } });
    expect(await real.csv('t1', { period: 'all' }, 'budget')).toEqual({ blob: 'BLOB', name: 'Tripzy_x.csv' });
    expect(get).toHaveBeenCalledWith('/trips/t1/reports/export/csv', expect.objectContaining({ responseType: 'blob', timeout: 120_000 }));
    expect(get.mock.lastCall[1].params.get('report')).toBe('budget');
    get.mockResolvedValue({ data: { ok: 1 }, headers: {} });
    await real.member('t1', { userId: 'u1', page: 2 });
    expect(get.mock.lastCall[0]).toBe('/trips/t1/reports/members/u1');
    expect(get.mock.lastCall[1].params.get('page')).toBe('2');
  });

  it('reads the reason out of a failed download', async () => {
    const { reportService: real } = await vi.importActual('../../services/reportService');
    const body = new Blob([]);
    body.text = async () => JSON.stringify({ error: { code: 'rate_limited', message: 'Too many requests.' } });
    vi.spyOn(api, 'get').mockRejectedValue(Object.assign(new Error('429'), { response: { status: 429, data: body } }));
    await expect(real.pdf('t1', {})).rejects.toMatchObject({ response: { data: { error: { message: 'Too many requests.' } } } });
  });
});

describe('Report helpers', () => {
  it('folds small categories into one slice without losing a paisa', () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ category: { id: ['food_dining', 'fuel', 'other'][i] ?? `c${i}`, name: `C${i}` }, total_minor: 1000 - i, percent_bp: 800, expense_count: 1 }));
    const slices = donutSlices(rows);
    expect(slices).toHaveLength(6);
    expect(slices.at(-1)).toMatchObject({ name: '7 smaller categories', count: 7 });
    expect(slices.reduce((n, s) => n + s.total_minor, 0)).toBe(rows.reduce((n, r) => n + r.total_minor, 0));
    expect(new Set(slices.map((s) => s.fill)).size).toBe(6);
    expect(donutSlices(rows.slice(0, 1))[0].fill).toBe(SERIES[0]);
  });
  it('names periods', () => {
    expect(periodText({ preset: 'all' })).toBe('All time');
    expect(periodText({ preset: 'custom', date_from: '2026-12-01', date_to: null })).toMatch(/^from .*2026/);
    expect(pointLabel({ start: '2026-12-01', end: '2026-12-31' }, 'month', { long: true })).toBe('December 2026');
  });
});
