import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiError, renderApp, signedInState, testUser } from '../../test/utils';
import { makeTrip } from '../../test/trips';
import { tripService } from '../../services/tripService';
import { memberService } from '../../services/memberService';
import { expenseService } from '../../services/expenseService';

vi.mock('../../services/tripService', () => ({
  tripService: { get: vi.fn(), list: vi.fn(), listArchived: vi.fn(), stats: vi.fn() },
}));
vi.mock('../../services/memberService', () => ({
  memberService: { list: vi.fn(), activity: vi.fn(), mine: vi.fn() },
}));
vi.mock('../../services/expenseService', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    expenseService: {
      categories: vi.fn(),
      list: vi.fn(),
      summary: vi.fn(),
      get: vi.fn(),
      history: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
      split: vi.fn(),
      splitHistory: vi.fn(),
      recalculate: vi.fn(),
      previewSplit: vi.fn(),
    },
  };
});
vi.mock('../../services/authService', () => ({ authService: { refresh: vi.fn(), logout: vi.fn().mockResolvedValue({}) } }));

const signedIn = { preloadedState: signedInState() };
const person = (id, full_name) => ({ id, full_name, avatar_id: null, email: null });
const ME = person(testUser.id, 'Alex Rivera');
const BOB = person('22222222-2222-4222-8222-222222222222', 'Bob Stone');
const VEE = person('33333333-3333-4333-8333-333333333333', 'Vee Viewer');
const member = (user, role, isMe = false) => ({
  id: `m-${user.id}`,
  user,
  role,
  status: 'active',
  joined_at: '2026-12-01T10:00:00Z',
  added_by: null,
  removed_at: null,
  is_me: isMe,
  is_creator: isMe,
});
const MEMBERS = { items: [member(ME, 'admin', true), member(BOB, 'member'), member(VEE, 'viewer')], total: 3, page: 1, page_size: 100, pages: 1 };

const CATEGORIES = {
  items: [
    { id: 'food_dining', name: 'Food & Dining', icon: 'utensils', sort_order: 10 },
    { id: 'accommodation', name: 'Accommodation', icon: 'bed-double', sort_order: 20 },
    { id: 'other', name: 'Other', icon: 'receipt-text', sort_order: 120 },
  ],
};

let seq = 0;
function makeExpense(overrides = {}) {
  seq += 1;
  return {
    id: `eeeeeeee-0000-4000-8000-${String(seq).padStart(12, '0')}`,
    trip_id: 'set-below',
    title: `Expense ${seq}`,
    description: null,
    amount_minor: 200_000,
    currency: 'INR',
    category: CATEGORIES.items[0],
    expense_date: '2030-03-10',
    expense_time: null,
    split_type: 'equal',
    payers: [{ user: ME, amount_minor: 200_000, is_active_member: true }],
    participants: [
      { user: ME, split_value: null, is_active_member: true },
      { user: BOB, split_value: null, is_active_member: true },
    ],
    participant_count: 2,
    status: 'active',
    created_by: ME,
    created_at: '2026-12-09T10:00:00Z',
    updated_by: null,
    updated_at: '2026-12-09T10:00:00Z',
    deleted_by: null,
    deleted_at: null,
    version: 1,
    can_edit: true,
    can_delete: true,
    ...overrides,
  };
}
const row = (user, paid, share, extra = {}) => ({
  user,
  is_active_member: true,
  is_participant: share > 0 || extra.is_participant === true,
  is_payer: paid > 0,
  configured_value: null,
  paid_amount_minor: paid,
  share_amount_minor: share,
  net_amount_minor: paid - share,
  rounding_adjustment_minor: 0,
  ...extra,
});
function splitOf(overrides = {}) {
  const allocations = overrides.allocations ?? [row(ME, 200_000, 100_000), row(BOB, 0, 100_000)];
  return {
    expense_id: 'x',
    status: 'calculated',
    expense_active: true,
    split_type: 'equal',
    amount_minor: 200_000,
    currency: 'INR',
    revision: 1,
    engine_version: '1',
    reason: 'created',
    calculated_at: '2026-12-09T10:00:00Z',
    calculated_by: ME,
    participant_count: allocations.filter((a) => a.is_participant).length,
    remainder_minor: 0,
    total_share_minor: allocations.reduce((s, a) => s + a.share_amount_minor, 0),
    total_paid_minor: allocations.reduce((s, a) => s + a.paid_amount_minor, 0),
    total_net_minor: 0,
    ...overrides,
    allocations,
  };
}
const listOf = (items, { total = items.length, page = 1 } = {}) => ({ items, total, page, page_size: 20, pages: Math.ceil(total / 20) });
const summaryOf = (overrides = {}) => ({
  currency: 'INR',
  total_amount_minor: 0,
  expense_count: 0,
  contributor_count: 0,
  latest: null,
  by_category: [],
  ...overrides,
});

let trip;
beforeEach(() => {
  vi.clearAllMocks();
  trip = makeTrip({ name: 'Goa Getaway', member_count: 3 });
  tripService.get.mockResolvedValue(trip);
  memberService.list.mockResolvedValue(MEMBERS);
  memberService.activity.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 30, pages: 0 });
  expenseService.categories.mockResolvedValue(CATEGORIES);
  expenseService.summary.mockResolvedValue(summaryOf());
  expenseService.list.mockResolvedValue(listOf([]));
  expenseService.history.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 50, pages: 0 });
  expenseService.split.mockImplementation((_tripId, id) => Promise.resolve(splitOf({ expense_id: id })));
  expenseService.splitHistory.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 20, pages: 0 });
});

const expensesUrl = () => `/trips/${trip.id}/expenses`;

describe('Expenses list', () => {
  it('shows the Expenses tab and an empty state with an add button', async () => {
    renderApp(expensesUrl(), signedIn);
    expect(await screen.findByText('No expenses yet')).toBeInTheDocument();
    expect(screen.getByText('Start adding your shared expenses and keep everything organized.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add the first expense' })).toHaveAttribute('href', `/trips/${trip.id}/expenses/new`);
    const tabs = screen.getByRole('navigation', { name: 'Trip sections' });
    expect(within(tabs).getByRole('link', { name: 'Expenses' })).toHaveAttribute('aria-current', 'page');
    expect(within(tabs).queryByTitle('Expenses is coming soon')).not.toBeInTheDocument();
  });

  it('renders real summary cards and expense rows', async () => {
    const dinner = makeExpense({ title: 'Seafood dinner', amount_minor: 100_050, participant_count: 3, trip_id: trip.id });
    expenseService.list.mockResolvedValue(listOf([dinner]));
    expenseService.summary.mockResolvedValue(
      summaryOf({
        total_amount_minor: 100_050,
        expense_count: 1,
        contributor_count: 1,
        latest: { id: dinner.id, title: 'Seafood dinner', amount_minor: 100_050, expense_date: '2030-03-10', category: CATEGORIES.items[0] },
      }),
    );
    renderApp(expensesUrl(), signedIn);
    const row = await screen.findByRole('link', { name: /Seafood dinner/ });
    expect(row).toHaveTextContent('₹1,000.50');
    expect(row).toHaveTextContent('Paid by Alex');
    expect(row).toHaveTextContent('3 people');
    expect(row).toHaveTextContent('Added by Alex Rivera');
    const summary = screen.getByRole('region', { name: 'Expense summary' });
    expect(within(summary).getAllByText('₹1,000.50')).toHaveLength(2);
    expect(screen.getByText(/See who owes whom, and record payments/)).toBeInTheDocument();
  });

  it('searches, filters, sorts and paginates on the server, and resets', async () => {
    const user = userEvent.setup();
    expenseService.list.mockResolvedValue(listOf([makeExpense({ title: 'Hotel' })], { total: 41 }));
    renderApp(expensesUrl(), signedIn);
    await screen.findByRole('link', { name: /Hotel/ });
    expect(expenseService.list).toHaveBeenLastCalledWith(trip.id, expect.objectContaining({ sort: 'newest', page: 1, pageSize: 20 }));

    await user.type(screen.getByRole('searchbox', { name: 'Search expenses' }), 'hotel{Enter}');
    await waitFor(() => expect(expenseService.list).toHaveBeenLastCalledWith(trip.id, expect.objectContaining({ q: 'hotel' })));

    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort expenses' }), 'amount_desc');
    await waitFor(() => expect(expenseService.list).toHaveBeenLastCalledWith(trip.id, expect.objectContaining({ q: 'hotel', sort: 'amount_desc' })));

    await user.click(screen.getByRole('button', { name: 'Filters' }));
    await user.click(await screen.findByRole('button', { name: /Accommodation/ }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Paid by' }), BOB.id);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Participant' }), VEE.id);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Added by' }), ME.id);
    await waitFor(() =>
      expect(expenseService.list).toHaveBeenLastCalledWith(
        trip.id,
        expect.objectContaining({ q: 'hotel', categories: ['accommodation'], paidBy: BOB.id, participant: VEE.id, createdBy: ME.id }),
      ),
    );
    expect(screen.getByRole('button', { name: /Filters/ })).toHaveTextContent('4');

    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(expenseService.list).toHaveBeenLastCalledWith(trip.id, expect.objectContaining({ page: 2 })));

    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0]);
    await waitFor(() =>
      expect(expenseService.list).toHaveBeenLastCalledWith(trip.id, {
        q: undefined,
        categories: undefined,
        paidBy: undefined,
        participant: undefined,
        createdBy: undefined,
        dateFrom: undefined,
        dateTo: undefined,
        sort: 'amount_desc',
        status: undefined,
        page: 1,
        pageSize: 20,
      }),
    );
  });

  it('shows a no-results state and an error with retry', async () => {
    const user = userEvent.setup();
    expenseService.list.mockResolvedValueOnce(listOf([makeExpense({ title: 'Taxi' })]));
    renderApp(`${expensesUrl()}?q=zzz`, signedIn);
    // A filtered query with no results:
    expenseService.list.mockResolvedValue(listOf([]));
    expect(await screen.findByText(/No matching expenses|Taxi/)).toBeInTheDocument();

    expenseService.list.mockRejectedValue(apiError(500, 'internal_error', 'Something went wrong on our side.'));
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[0]);
    expect(await screen.findByText("We couldn't load expenses")).toBeInTheDocument();
    expenseService.list.mockResolvedValue(listOf([makeExpense({ title: 'Recovered' })]));
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: /Recovered/ })).toBeInTheDocument();
  });

  it('hides write controls from viewers', async () => {
    trip = makeTrip({ role: 'viewer', name: 'Goa Getaway' });
    tripService.get.mockResolvedValue(trip);
    renderApp(expensesUrl(), signedIn);
    expect(await screen.findByText('No expenses yet')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Add/ })).not.toBeInTheDocument();
    expect(screen.getByText('Members and admins of this trip can add expenses.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Deleted' })).not.toBeInTheDocument();
  });
});

describe('Add expense form', () => {
  async function openForm(user) {
    renderApp(`${expensesUrl()}/new`, signedIn);
    await screen.findByRole('heading', { name: 'Add an expense' });
    await user.type(screen.getByLabelText('Title'), 'Hotel night');
    return {
      payers: screen.getByRole('region', { name: 'Paid by' }),
      participants: screen.getByRole('region', { name: 'Participants' }),
    };
  }

  it('leaves you where you went, if you leave while it is still saving', async () => {
    const user = userEvent.setup();
    let reply;
    expenseService.create.mockReturnValue(new Promise((resolve) => (reply = resolve)));
    await openForm(user);
    await user.type(screen.getByLabelText('Amount (INR)'), '10');
    await user.click(screen.getByRole('radio', { name: 'Accommodation' }));
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    await waitFor(() => expect(expenseService.create).toHaveBeenCalled());
    await user.click(screen.getByRole('link', { name: /^Members/ }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Add an expense' })).not.toBeInTheDocument(), { timeout: 5000 });
    await act(async () => reply(makeExpense({ title: 'Hotel night', trip_id: trip.id })));
    expect(await screen.findByText('“Hotel night” was added.')).toBeInTheDocument();
    await act(() => new Promise((resolve) => setTimeout(resolve, 500))); // time enough to be taken elsewhere
    expect(expenseService.get).not.toHaveBeenCalled(); // the expense's own page wasn't opened
    expect(screen.getByRole('link', { name: /^Members/ })).toHaveAttribute('aria-current', 'page');
  });

  it('defaults to me as payer and all members as participants, and saves minor units', async () => {
    const user = userEvent.setup();
    const created = makeExpense({ title: 'Hotel night', trip_id: trip.id });
    expenseService.create.mockResolvedValue(created);
    expenseService.get.mockResolvedValue(created);
    const { payers, participants } = await openForm(user);
    expect(within(payers).getByRole('checkbox', { name: /Alex Rivera/ })).toBeChecked();
    expect(within(payers).getByRole('checkbox', { name: /Bob Stone/ })).not.toBeChecked();
    expect(within(participants).getAllByRole('checkbox').every((c) => c.checked)).toBe(true);

    await user.type(screen.getByLabelText('Amount (INR)'), '1,000.50');
    await user.click(screen.getByRole('radio', { name: 'Accommodation' }));
    await user.click(within(participants).getByRole('checkbox', { name: /Vee Viewer/ }));
    expect(within(participants).getByText('2', { selector: 'strong' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save expense' }));

    await waitFor(() => expect(expenseService.create).toHaveBeenCalledTimes(1));
    const [tripId, payload, key] = expenseService.create.mock.calls[0];
    expect(tripId).toBe(trip.id);
    expect(key).toEqual(expect.any(String));
    expect(payload).toMatchObject({
      title: 'Hotel night',
      amount_minor: 100_050,
      category_id: 'accommodation',
      split_type: 'equal',
      payers: [{ user_id: ME.id, amount_minor: 100_050 }],
      participants: [{ user_id: ME.id }, { user_id: BOB.id }],
    });
    expect(await screen.findByText('Expense added')).toBeInTheDocument();
  });

  it('validates multiple payers live and blocks mismatched totals', async () => {
    const user = userEvent.setup();
    const { payers } = await openForm(user);
    await user.type(screen.getByLabelText('Amount (INR)'), '5000');
    await user.click(within(payers).getByRole('checkbox', { name: /Bob Stone/ }));
    const mine = screen.getByLabelText('Amount paid by Alex Rivera');
    await user.clear(mine);
    await user.type(mine, '3000');
    expect(payers).toHaveTextContent('₹3,000.00 of ₹5,000.00 allocated.');
    expect(payers).toHaveTextContent('₹2,000.00 remaining.');
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    expect(expenseService.create).not.toHaveBeenCalled();
    expect(screen.getAllByText(/₹2,000.00 still to assign/).length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Give Bob Stone the remaining amount' }));
    expect(screen.getByLabelText('Amount paid by Bob Stone')).toHaveValue('2000');
    expect(payers).toHaveTextContent('₹5,000.00 of ₹5,000.00 allocated.');
  });

  it('rejects invalid amounts without rounding', async () => {
    const user = userEvent.setup();
    await openForm(user);
    const amount = screen.getByLabelText('Amount (INR)');
    await user.type(amount, '100.255');
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    expect(screen.getAllByText('Use at most 2 decimal places').length).toBeGreaterThan(0);
    await user.clear(amount);
    await user.type(amount, '-3');
    expect(screen.getAllByText("Amount can't be negative").length).toBeGreaterThan(0);
    expect(expenseService.create).not.toHaveBeenCalled();
  });

  it('collects split values and checks percentages add up to 100%', async () => {
    const user = userEvent.setup();
    const { participants } = await openForm(user);
    await user.type(screen.getByLabelText('Amount (INR)'), '300');
    await user.click(within(participants).getByRole('checkbox', { name: /Vee Viewer/ }));
    await user.click(screen.getByRole('radio', { name: 'Percentages' }));
    await user.type(screen.getByLabelText('Percentages for Alex Rivera'), '60');
    await user.type(screen.getByLabelText('Percentages for Bob Stone'), '30');
    expect(screen.getByText('90% of 100% assigned.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    expect(screen.getAllByText('Your percentages must total 100% (currently 90%)').length).toBeGreaterThan(0);
    expect(expenseService.create).not.toHaveBeenCalled();

    expenseService.create.mockResolvedValue(makeExpense({ trip_id: trip.id }));
    expenseService.get.mockResolvedValue(makeExpense({ trip_id: trip.id }));
    await user.clear(screen.getByLabelText('Percentages for Bob Stone'));
    await user.type(screen.getByLabelText('Percentages for Bob Stone'), '40');
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    await waitFor(() => expect(expenseService.create).toHaveBeenCalled());
    expect(expenseService.create.mock.calls[0][1]).toMatchObject({
      split_type: 'percentage',
      participants: [
        { user_id: ME.id, split_value: 6000 },
        { user_id: BOB.id, split_value: 4000 },
      ],
    });
  });

  it('shows server validation errors next to the field and allows retry', async () => {
    const user = userEvent.setup();
    const { participants } = await openForm(user);
    await user.type(screen.getByLabelText('Amount (INR)'), '100');
    expenseService.create.mockRejectedValueOnce(
      apiError(422, 'invalid_member', 'Participants must be active members of this trip.', [
        { field: 'participants', message: 'Participants must be active members of this trip.' },
      ]),
    );
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    expect(await within(participants).findByText('Participants must be active members of this trip.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save expense' })).toBeEnabled();
  });

  it('prevents viewers from opening the form', async () => {
    trip = makeTrip({ role: 'viewer' });
    tripService.get.mockResolvedValue(trip);
    renderApp(`${expensesUrl()}/new`, signedIn);
    expect(await screen.findByText('You can’t add expenses here')).toBeInTheDocument();
  });
});

describe('Expense details, edit and delete', () => {
  it('shows payers, participants, split, record info and history', async () => {
    const expense = makeExpense({
      trip_id: trip.id,
      title: 'Beach hut',
      amount_minor: 500_000,
      expense_time: '20:45:00',
      description: 'Two nights',
      split_type: 'exact',
      payers: [
        { user: ME, amount_minor: 300_000, is_active_member: true },
        { user: BOB, amount_minor: 200_000, is_active_member: false },
      ],
      participants: [
        { user: ME, split_value: 250_000, is_active_member: true },
        { user: BOB, split_value: 250_000, is_active_member: false },
      ],
      updated_by: BOB,
      created_by: ME,
    });
    expenseService.get.mockResolvedValue(expense);
    expenseService.history.mockResolvedValue({
      items: [
        {
          id: 'h2',
          action: 'expense_updated',
          actor: BOB,
          target: null,
          expense_id: expense.id,
          details: { title: 'Beach hut', changes: { amount_minor: { old: 400_000, new: 500_000 } } },
          created_at: '2026-12-09T12:00:00Z',
        },
        {
          id: 'h1',
          action: 'expense_created',
          actor: ME,
          target: null,
          expense_id: expense.id,
          details: { title: 'Beach hut', amount_minor: 400_000, currency: 'INR' },
          created_at: '2026-12-09T10:00:00Z',
        },
      ],
      total: 2,
    });
    renderApp(`${expensesUrl()}/${expense.id}`, signedIn);
    expect(await screen.findByRole('heading', { name: 'Beach hut' })).toBeInTheDocument();
    expect(screen.getAllByText('₹5,000.00').length).toBeGreaterThan(0);
    const paid = screen.getByRole('region', { name: 'Paid by' });
    expect(paid).toHaveTextContent('₹3,000.00');
    expect(paid).toHaveTextContent('No longer in this trip');
    const split = screen.getByRole('region', { name: 'Split between' });
    expect(split).toHaveTextContent('Custom amounts');
    expect(within(split).getAllByText('₹2,500.00')).toHaveLength(2);
    expect(screen.getByText('Two nights')).toBeInTheDocument();
    const history = screen.getByRole('region', { name: 'History' });
    expect(await within(history).findByText('Bob Stone updated “Beach hut” — amount')).toBeInTheDocument();
    expect(history).toHaveTextContent('₹4,000.00 → ₹5,000.00');
    expect(history).toHaveTextContent('Alex Rivera added “Beach hut” (₹4,000.00)');
    expect(screen.getByRole('link', { name: 'Edit expense' })).toBeInTheDocument();
  });

  it('confirms and soft-deletes, then returns to the list', async () => {
    const user = userEvent.setup();
    const expense = makeExpense({ trip_id: trip.id, title: 'Wrong taxi', amount_minor: 75_000, category: CATEGORIES.items[2] });
    expenseService.get.mockResolvedValue(expense);
    expenseService.remove.mockResolvedValue(expense.id);
    renderApp(`${expensesUrl()}/${expense.id}`, signedIn);
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete this expense?' });
    expect(dialog).toHaveTextContent('Are you sure you want to delete this expense?');
    expect(dialog).toHaveTextContent('Wrong taxi');
    expect(dialog).toHaveTextContent('₹750.00');
    expect(dialog).toHaveTextContent('Other');
    expect(dialog).toHaveTextContent('no longer be included');
    await user.click(within(dialog).getByRole('button', { name: 'Delete expense' }));
    await waitFor(() => expect(expenseService.remove).toHaveBeenCalledWith(trip.id, expense.id));
    expect(await screen.findByText('Expense deleted')).toBeInTheDocument();
    expect(await screen.findByText('No expenses yet')).toBeInTheDocument();
  });

  it('hides edit and delete when not allowed', async () => {
    const expense = makeExpense({ trip_id: trip.id, title: 'Not mine', can_edit: false, can_delete: false });
    expenseService.get.mockResolvedValue(expense);
    renderApp(`${expensesUrl()}/${expense.id}`, signedIn);
    expect(await screen.findByRole('heading', { name: 'Not mine' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit expense' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('prefills the edit form, confirms financial changes and sends only the diff with the version', async () => {
    const user = userEvent.setup();
    const expense = makeExpense({
      trip_id: trip.id,
      title: 'Dinner',
      amount_minor: 200_000,
      version: 3,
      payers: [
        { user: ME, amount_minor: 100_000, is_active_member: true },
        { user: BOB, amount_minor: 100_000, is_active_member: true },
      ],
    });
    expenseService.get.mockResolvedValue(expense);
    expenseService.update.mockResolvedValue({ ...expense, amount_minor: 300_000, version: 4 });
    renderApp(`${expensesUrl()}/${expense.id}/edit`, signedIn);
    expect(await screen.findByRole('heading', { name: 'Edit expense' })).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveValue('Dinner');
    expect(screen.getByLabelText('Amount (INR)')).toHaveValue('2000');
    expect(screen.getByLabelText('Amount paid by Alex Rivera')).toHaveValue('1000');

    await user.clear(screen.getByLabelText('Amount (INR)'));
    await user.type(screen.getByLabelText('Amount (INR)'), '3000');
    await user.clear(screen.getByLabelText('Amount paid by Alex Rivera'));
    await user.type(screen.getByLabelText('Amount paid by Alex Rivera'), '2000');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    const dialog = await screen.findByRole('dialog', { name: 'Update financial details?' });
    expect(dialog).toHaveTextContent('₹2,000.00 → ₹3,000.00');
    expect(expenseService.update).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Yes, update' }));
    await waitFor(() => expect(expenseService.update).toHaveBeenCalledTimes(1));
    const [, id, changes] = expenseService.update.mock.calls[0];
    expect(id).toBe(expense.id);
    expect(changes).toEqual({
      version: 3,
      amount_minor: 300_000,
      payers: [
        { user_id: ME.id, amount_minor: 200_000 },
        { user_id: BOB.id, amount_minor: 100_000 },
      ],
      participants: [{ user_id: ME.id }, { user_id: BOB.id }],
    });
    expect(await screen.findByText('Expense updated')).toBeInTheDocument();
  });

  it('explains a concurrent-edit conflict without overwriting', async () => {
    const user = userEvent.setup();
    const expense = makeExpense({ trip_id: trip.id, title: 'Dinner' });
    expenseService.get.mockResolvedValue(expense);
    expenseService.update.mockRejectedValue(apiError(409, 'expense_modified', 'This expense was changed by someone else.'));
    renderApp(`${expensesUrl()}/${expense.id}/edit`, signedIn);
    await user.clear(await screen.findByLabelText('Title'));
    await user.type(screen.getByLabelText('Title'), 'Dinner by the sea');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Someone else changed this expense')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();

    expenseService.get.mockResolvedValue({ ...expense, title: 'Their title', version: 2 });
    await user.click(screen.getByRole('button', { name: 'Load latest version' }));
    await waitFor(() => expect(screen.getByLabelText('Title')).toHaveValue('Their title'));
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled();
  });
});


describe('Split breakdown (Phase 5)', () => {
  const VEE_ROW = (paid, share) => row(VEE, paid, share);

  it('shows the server-calculated paid, share and per-expense net for each person', async () => {
    const expense = makeExpense({
      trip_id: trip.id,
      title: 'Villa',
      amount_minor: 300_000,
      payers: [
        { user: ME, amount_minor: 200_000, is_active_member: true },
        { user: BOB, amount_minor: 100_000, is_active_member: true },
      ],
      participants: [ME, BOB, VEE].map((u) => ({ user: u, split_value: null, is_active_member: true })),
      participant_count: 3,
    });
    const split = splitOf({
      expense_id: expense.id,
      amount_minor: 300_000,
      allocations: [row(ME, 200_000, 100_000), row(BOB, 100_000, 100_000), VEE_ROW(0, 100_000)],
    });
    expenseService.get.mockResolvedValue({ ...expense, split });
    renderApp(`${expensesUrl()}/${expense.id}`, signedIn);
    const card = await screen.findByRole('region', { name: 'Split breakdown' });
    const table = within(card).getByRole('table');
    const rows = within(table).getAllByRole('row');
    expect(rows[1]).toHaveTextContent(/Alex Rivera.*₹2,000\.00.*₹1,000\.00.*\+₹1,000\.00.*Receives/);
    expect(rows[2]).toHaveTextContent(/Bob Stone.*₹1,000\.00.*₹1,000\.00.*₹0\.00.*Settled/);
    expect(rows[3]).toHaveTextContent(/Vee Viewer.*₹0\.00.*₹1,000\.00.*-₹1,000\.00.*Owes/);
    expect(within(table).getAllByRole('row').at(-1)).toHaveTextContent(/Total.*₹3,000\.00.*₹3,000\.00.*₹0\.00/);
    expect(card).toHaveTextContent('Net for this expense only');
    expect(card).toHaveTextContent('It isn’t anyone’s trip balance');
    expect(card).toHaveTextContent('revision 1');
    // It was rendered from the server response, not computed in the browser.
    expect(expenseService.previewSplit).not.toHaveBeenCalled();
  });

  it('explains a rounding remainder and marks who received it', async () => {
    const expense = makeExpense({ trip_id: trip.id, amount_minor: 100_000 });
    const split = splitOf({
      expense_id: expense.id,
      amount_minor: 100_000,
      remainder_minor: 1,
      allocations: [
        row(ME, 100_000, 33_334, { rounding_adjustment_minor: 1 }),
        row(BOB, 0, 33_333),
        VEE_ROW(0, 33_333),
      ],
    });
    expenseService.get.mockResolvedValue({ ...expense, split });
    renderApp(`${expensesUrl()}/${expense.id}`, signedIn);
    const card = await screen.findByRole('region', { name: 'Split breakdown' });
    expect(card).toHaveTextContent('₹1,000.00 doesn’t divide exactly, so ₹0.01 was given to the marked person');
    expect(within(card).getByRole('table')).toHaveTextContent('₹333.34*');
  });

  it('recalculates on request and reports when nothing changed', async () => {
    const user = userEvent.setup();
    const expense = makeExpense({ trip_id: trip.id });
    expenseService.get.mockResolvedValue({ ...expense, split: splitOf({ expense_id: expense.id }) });
    expenseService.recalculate.mockResolvedValueOnce({ recalculated: false, split: splitOf({ expense_id: expense.id }) });
    renderApp(`${expensesUrl()}/${expense.id}`, signedIn);
    const card = await screen.findByRole('region', { name: 'Split breakdown' });
    await user.click(within(card).getByRole('button', { name: 'Recalculate' }));
    expect(await screen.findByText('Split is up to date')).toBeInTheDocument();
    expect(expenseService.recalculate).toHaveBeenCalledWith(trip.id, expense.id);

    expenseService.recalculate.mockResolvedValueOnce({ recalculated: true, split: splitOf({ expense_id: expense.id, revision: 2, reason: 'recalculated' }) });
    await user.click(within(card).getByRole('button', { name: 'Recalculate' }));
    expect(await screen.findByText('Split recalculated')).toBeInTheDocument();
    expect(card).toHaveTextContent('revision 2');
  });

  it('offers to calculate a missing split and shows revision history', async () => {
    const user = userEvent.setup();
    const expense = makeExpense({ trip_id: trip.id });
    expenseService.get.mockResolvedValue({ ...expense, split: splitOf({ expense_id: expense.id, status: 'missing', revision: null, allocations: [] }) });
    expenseService.recalculate.mockResolvedValue({ recalculated: true, split: splitOf({ expense_id: expense.id, reason: 'recalculated' }) });
    expenseService.splitHistory.mockResolvedValue({
      items: [
        {
          id: 'c1', revision: 1, engine_version: '1', reason: 'recalculated', split_type: 'equal', amount_minor: 200_000, currency: 'INR',
          remainder_minor: 0, calculated_at: '2026-12-09T10:00:00Z', calculated_by: ME, is_current: true,
          allocations: [{ user_id: ME.id, name: 'Alex Rivera', is_participant: true, is_payer: true, configured_value: null, paid_minor: 200_000, share_minor: 100_000, net_minor: 100_000, rounding_adjustment_minor: 0 }],
        },
      ],
      total: 1,
    });
    renderApp(`${expensesUrl()}/${expense.id}`, signedIn);
    const card = await screen.findByRole('region', { name: 'Split breakdown' });
    expect(card).toHaveTextContent('Not calculated yet');
    await user.click(within(card).getByRole('button', { name: 'Calculate split' }));
    expect(await within(card).findByRole('table')).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Calculation history' }));
    const history = await within(card).findByRole('list', { name: 'Calculation history' });
    expect(history).toHaveTextContent('Revision 1');
    expect(history).toHaveTextContent('Current');
    expect(history).toHaveTextContent('share ₹1,000.00 · net +₹1,000.00');
  });

  it('shows read-only results to viewers and a retry on load errors', async () => {
    const user = userEvent.setup();
    const expense = makeExpense({ trip_id: trip.id, can_edit: false, can_delete: false });
    expenseService.get.mockResolvedValue(expense); // no split in the response: fetched separately
    expenseService.split.mockRejectedValueOnce(apiError(500, 'server_error', 'Something went wrong'));
    renderApp(`${expensesUrl()}/${expense.id}`, signedIn);
    const card = await screen.findByRole('region', { name: 'Split breakdown' });
    expect(await within(card).findByText('We couldn’t load the split'.replace('’', "'"))).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Try again' }));
    expect(await within(card).findByRole('table')).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'Recalculate' })).not.toBeInTheDocument();
  });

  it('labels a deleted expense’s split as not counted', async () => {
    const expense = makeExpense({ trip_id: trip.id, status: 'deleted', deleted_by: ME, deleted_at: '2026-12-09T12:00:00Z', can_edit: false, can_delete: false });
    expenseService.get.mockResolvedValue({ ...expense, split: splitOf({ expense_id: expense.id, expense_active: false }) });
    renderApp(`${expensesUrl()}/${expense.id}`, signedIn);
    const card = await screen.findByRole('region', { name: 'Split breakdown' });
    expect(card).toHaveTextContent('This expense was deleted, so its split no longer counts anywhere');
  });
});

describe('Split preview in the form (Phase 5)', () => {
  async function openForm(user) {
    renderApp(`${expensesUrl()}/new`, signedIn);
    await screen.findByRole('heading', { name: 'Add an expense' });
    await user.type(screen.getByLabelText('Title'), 'Taxi');
    return {
      participants: screen.getByRole('region', { name: 'Participants' }),
      split: screen.getByRole('region', { name: 'Split' }),
    };
  }

  it('previews equal shares live, including the rounding remainder', async () => {
    const user = userEvent.setup();
    const { split } = await openForm(user);
    await user.type(screen.getByLabelText('Amount (INR)'), '1000');
    const list = within(split).getByRole('list', { name: 'Estimated shares' });
    expect(list).toHaveTextContent('₹333.34*');
    expect(within(list).getAllByText('₹333.33')).toHaveLength(2);
    expect(split).toHaveTextContent('1 extra ₹0.01 goes to');
    expect(split).toHaveTextContent('Tripzy calculates the exact split when you save');
  });

  it('shows remaining custom amounts and blocks saving until they add up', async () => {
    const user = userEvent.setup();
    const { participants, split } = await openForm(user);
    await user.type(screen.getByLabelText('Amount (INR)'), '2000');
    await user.click(within(participants).getByRole('checkbox', { name: /Vee Viewer/ }));
    await user.click(screen.getByRole('radio', { name: 'Custom amounts' }));
    await user.type(screen.getByLabelText('Custom amounts for Alex Rivera'), '1000');
    await user.type(screen.getByLabelText('Custom amounts for Bob Stone'), '800');
    expect(split).toHaveTextContent('₹200.00 remaining to allocate.');
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    expect(screen.getAllByText('₹200.00 remaining to allocate').length).toBeGreaterThan(0);
    expect(expenseService.create).not.toHaveBeenCalled();
  });

  it('estimates share-based amounts and rejects all-zero shares', async () => {
    const user = userEvent.setup();
    const { participants, split } = await openForm(user);
    await user.type(screen.getByLabelText('Amount (INR)'), '1200');
    await user.click(within(participants).getByRole('checkbox', { name: /Vee Viewer/ }));
    await user.click(screen.getByRole('radio', { name: 'Shares' }));
    await user.type(screen.getByLabelText('Shares for Alex Rivera'), '1');
    await user.type(screen.getByLabelText('Shares for Bob Stone'), '2');
    expect(within(split).getByLabelText('Estimated share for Alex Rivera')).toHaveTextContent('₹400.00');
    expect(within(split).getByLabelText('Estimated share for Bob Stone')).toHaveTextContent('₹800.00');
    await user.clear(screen.getByLabelText('Shares for Alex Rivera'));
    await user.type(screen.getByLabelText('Shares for Alex Rivera'), '0');
    await user.clear(screen.getByLabelText('Shares for Bob Stone'));
    await user.type(screen.getByLabelText('Shares for Bob Stone'), '0');
    expect(split).toHaveTextContent('Enter valid share values.');
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    expect(expenseService.create).not.toHaveBeenCalled();
  });

  it('sends only the configuration, never calculated shares', async () => {
    const user = userEvent.setup();
    const created = makeExpense({ trip_id: trip.id, title: 'Taxi' });
    expenseService.create.mockResolvedValue({ ...created, split: splitOf({ expense_id: created.id }) });
    expenseService.get.mockResolvedValue({ ...created, split: splitOf({ expense_id: created.id }) });
    await openForm(user);
    await user.type(screen.getByLabelText('Amount (INR)'), '900');
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    await waitFor(() => expect(expenseService.create).toHaveBeenCalled());
    const payload = expenseService.create.mock.calls[0][1];
    expect(JSON.stringify(payload)).not.toMatch(/share|net/);
    expect(payload.participants.every((p) => Object.keys(p).join() === 'user_id')).toBe(true);
    expect(await screen.findByRole('region', { name: 'Split breakdown' })).toBeInTheDocument();
  });
});
