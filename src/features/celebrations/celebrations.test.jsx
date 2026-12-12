import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { makeStore } from '../../app/store';
import { CelebrationLayer } from '../../components/celebrations/CelebrationLayer';
import { memberService } from '../../services/memberService';
import { expenseService } from '../../services/expenseService';
import { reportService } from '../../services/reportService';
import { settlementService } from '../../services/settlementService';
import { tripService } from '../../services/tripService';
import { makeTrip } from '../../test/trips';
import { apiError, signedInState, testUser } from '../../test/utils';
import { logoutUser } from '../auth/authSlice';
import { createExpense, updateExpense } from '../expenses/expensesSlice';
import { acceptMyInvitation, inviteMembers } from '../members/membersSlice';
import { confirmSettlement, createSettlement, fetchBalances, rejectSettlement } from '../settlements/settlementsSlice';
import { changeTripStatus, createTrip, fetchTrip, updateTrip } from '../trips/tripsSlice';
import { MESSAGES } from './celebrationListener';
import { celebrate, selectCelebration } from './celebrationSlice';

vi.mock('../../services/tripService', () => ({ tripService: { get: vi.fn(), create: vi.fn(), update: vi.fn(), changeStatus: vi.fn() } }));
vi.mock('../../services/memberService', () => ({ memberService: { invite: vi.fn(), acceptMine: vi.fn() } }));
vi.mock('../../services/expenseService', () => ({ expenseService: { create: vi.fn(), update: vi.fn() } }));
vi.mock('../../services/reportService', () => ({ reportService: { budget: vi.fn() } }));
vi.mock('../../services/settlementService', async (original) => ({
  ...(await original()),
  settlementService: { balances: vi.fn(), confirm: vi.fn(), reject: vi.fn(), create: vi.fn() },
}));
vi.mock('../../services/authService', () => ({ authService: { logout: vi.fn().mockResolvedValue({}) } }));

const balances = (statuses, pending = 0) => ({
  integrity: { ok: true },
  summary: { expense_count: 2, pending_count: pending },
  members: statuses.map((status) => ({ status })),
});
const budget = (status, actual, limit = 4_500_000) => ({ budget: { status, budget_minor: limit, actual_minor: actual } });

let store;
let seen; // every celebration started, in order
const start = () => {
  store = makeStore(signedInState());
  seen = [];
  let last = null;
  store.subscribe(() => {
    const current = selectCelebration(store.getState());
    if (current && current.id !== last) seen.push({ size: current.size, message: current.message });
    last = current?.id;
  });
};
const run = (thunk) => store.dispatch(thunk);
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

beforeEach(() => {
  vi.resetAllMocks();
  settlementService.balances.mockResolvedValue(balances(['owes', 'gets_back']));
  reportService.budget.mockResolvedValue(budget('under', 100));
  start();
});

describe('Creating a trip', () => {
  const trip = makeTrip();
  it('is celebrated once, even when the server answers twice with the same trip', async () => {
    tripService.create.mockResolvedValue(trip);
    await run(createTrip({ values: {}, idempotencyKey: 'k' }));
    await run(createTrip({ values: {}, idempotencyKey: 'k' }));
    expect(seen).toEqual([{ size: 'small', message: null }]);
  });

  it('is not celebrated when it fails, nor when an existing trip is opened', async () => {
    tripService.create.mockRejectedValue(apiError(422, 'validation_error', 'Nope'));
    tripService.get.mockResolvedValue(trip);
    await run(createTrip({ values: {}, idempotencyKey: 'k' }));
    await run(fetchTrip(trip.id));
    await settle();
    expect(seen).toEqual([]);
  });

  it('is remembered after a refresh and in other tabs, per person', async () => {
    tripService.create.mockResolvedValue(trip);
    await run(createTrip({ values: {}, idempotencyKey: 'k' }));
    start();
    await run(createTrip({ values: {}, idempotencyKey: 'k' }));
    expect(seen).toEqual([]);

    store = makeStore(signedInState({ ...testUser, id: 'someone-else' }));
    await run(createTrip({ values: {}, idempotencyKey: 'k' }));
    expect(selectCelebration(store.getState())).not.toBeNull();
  });

  it('still works once per tab where the browser blocks storage', async () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    tripService.create.mockResolvedValue(trip);
    await run(createTrip({ values: {}, idempotencyKey: 'k' }));
    await run(createTrip({ values: {}, idempotencyKey: 'k' }));
    expect(seen).toHaveLength(1);
  });
});

describe('Completing a trip', () => {
  const trip = makeTrip({ status: 'completed' });
  it('gets the big one, and says "settled" only when that is true', async () => {
    tripService.changeStatus.mockResolvedValue(trip);
    await run(changeTripStatus({ id: trip.id, status: 'completed' }));
    await waitFor(() => expect(seen).toEqual([{ size: 'big', message: MESSAGES.tripCompleted }]));

    const other = makeTrip({ status: 'completed' });
    tripService.changeStatus.mockResolvedValue(other);
    settlementService.balances.mockResolvedValue(balances(['settled', 'settled']));
    await run(changeTripStatus({ id: other.id, status: 'completed' }));
    await waitFor(() => expect(seen.at(-1)).toEqual({ size: 'big', message: MESSAGES.tripCompletedSettled }));
  });

  it('is not celebrated again after reopening, on reopening, or on failure', async () => {
    tripService.changeStatus.mockResolvedValue(trip);
    await run(changeTripStatus({ id: trip.id, status: 'completed' }));
    tripService.changeStatus.mockResolvedValue({ ...trip, status: 'active' });
    await run(changeTripStatus({ id: trip.id, status: 'active' }));
    tripService.changeStatus.mockResolvedValue(trip);
    await run(changeTripStatus({ id: trip.id, status: 'completed' }));
    tripService.changeStatus.mockRejectedValue(apiError(409, 'conflict', 'No'));
    await run(changeTripStatus({ id: makeTrip().id, status: 'completed' }));
    await settle();
    expect(seen).toHaveLength(1);
  });
});

describe('Payments', () => {
  it('are celebrated when confirmed, once', async () => {
    settlementService.confirm.mockResolvedValue({ id: 's1', status: 'confirmed' });
    await run(confirmSettlement({ tripId: 't', id: 's1' }));
    await run(confirmSettlement({ tripId: 't', id: 's1' }));
    await settle();
    expect(seen).toEqual([{ size: 'sparkle', message: MESSAGES.settled }]);
  });

  it('are not when only reported, rejected, refused, or looked at', async () => {
    settlementService.create.mockResolvedValue({ id: 's1', status: 'pending' });
    settlementService.reject.mockResolvedValue({ id: 's1', status: 'rejected' });
    settlementService.confirm.mockRejectedValue(apiError(409, 'conflict', 'Already changed'));
    await run(createSettlement({ tripId: 't', payload: {}, idempotencyKey: 'k' }));
    await run(rejectSettlement({ tripId: 't', id: 's1', reason: 'no' }));
    await run(confirmSettlement({ tripId: 't', id: 's1' }));
    await run(fetchBalances({ tripId: 't' }));
    await settle();
    expect(seen).toEqual([]);
  });

  it('that settle the last debt get a message of their own', async () => {
    settlementService.confirm.mockResolvedValue({ id: 's2', status: 'confirmed' });
    settlementService.balances.mockResolvedValue(balances(['settled', 'settled']));
    await run(confirmSettlement({ tripId: 't', id: 's2' }));
    await settle();
    expect(seen).toEqual([{ size: 'small', message: MESSAGES.allSettled }]); // one celebration, not two
  });

  it('that leave another payment waiting do not', async () => {
    settlementService.confirm.mockResolvedValue({ id: 's3', status: 'confirmed' });
    settlementService.balances.mockResolvedValue(balances(['settled', 'settled'], 1));
    await run(confirmSettlement({ tripId: 't', id: 's3' }));
    await settle();
    expect(seen).toEqual([{ size: 'sparkle', message: MESSAGES.settled }]);
  });
});

describe('Matching the budget', () => {
  const trip = makeTrip({ estimated_budget: '45000.00' });
  const add = async (t = trip) => {
    tripService.get.mockResolvedValue(t);
    await run(fetchTrip(t.id));
    expenseService.create.mockResolvedValue({ id: 'e1', title: 'Dinner', status: 'active', version: 1 });
    await run(createExpense({ tripId: t.id, payload: {}, idempotencyKey: 'k' }));
    await settle();
  };

  it('is celebrated when spending comes to exactly the budget, and only the first time', async () => {
    reportService.budget.mockResolvedValue(budget('exact', 4_500_000));
    await add();
    await add();
    expect(seen).toEqual([{ size: 'big', message: MESSAGES.budget }]);
  });

  it.each([
    ['under by one paisa', budget('under', 4_499_999)],
    ['over by one paisa', budget('over', 4_500_001)],
    ['figures that disagree with the status', budget('exact', 4_499_999)],
  ])('is not celebrated when %s', async (_, answer) => {
    reportService.budget.mockResolvedValue(answer);
    await add();
    expect(seen).toEqual([]);
  });

  it('asks the server only when there is a budget and the amount changed', async () => {
    await add(makeTrip({ estimated_budget: null }));
    await add(makeTrip({ estimated_budget: '0.00' }));
    expenseService.update.mockResolvedValue({ id: 'e1', status: 'active', version: 2 });
    await run(updateExpense({ tripId: trip.id, id: 'e1', changes: { title: 'Lunch', version: 1 } }));
    expect(reportService.budget).not.toHaveBeenCalled();
  });

  it('notices a budget that is changed to what was spent', async () => {
    reportService.budget.mockResolvedValue(budget('exact', 4_500_000));
    tripService.update.mockResolvedValue(trip);
    await run(updateTrip({ id: trip.id, changes: { name: 'New name' } }));
    await settle();
    expect(seen).toEqual([]);
    await run(updateTrip({ id: trip.id, changes: { estimated_budget: '45000.00' } }));
    await waitFor(() => expect(seen).toHaveLength(1));
  });

  it('stays quiet when the check fails', async () => {
    reportService.budget.mockRejectedValue(apiError(403, 'forbidden', 'No'));
    await add();
    expect(seen).toEqual([]);
  });
});

describe('People', () => {
  it('sparkles when invitations go out, not when none did', async () => {
    memberService.invite.mockResolvedValue({ results: [], invited: 0 });
    await run(inviteMembers({ tripId: 't', emails: ['a@b.c'], role: 'member' }));
    expect(seen).toEqual([]);
    memberService.invite.mockResolvedValue({ results: [], invited: 2 });
    await run(inviteMembers({ tripId: 't', emails: ['a@b.c'], role: 'member' }));
    expect(seen).toEqual([{ size: 'sparkle', message: null }]);
  });

  it('celebrates joining a trip once', async () => {
    memberService.acceptMine.mockResolvedValue({ trip_id: 't', role: 'member', message: 'Welcome' });
    await run(acceptMyInvitation({ id: 'i' }));
    await run(acceptMyInvitation({ id: 'i' }));
    expect(seen).toEqual([{ size: 'small', message: null }]);
  });
});

describe('On screen', () => {
  const show = () =>
    render(
      <Provider store={store}>
        <CelebrationLayer />
      </Provider>,
    );

  it('shows the message, lets clicks through, and goes away by itself without coming back', () => {
    vi.useFakeTimers();
    const view = show();
    act(() => void run(celebrate({ size: 'big', message: 'Hurray!' })));
    expect(screen.getByText('Hurray!')).toBeInTheDocument();
    expect(screen.getByTestId('celebrations')).toHaveClass('pointer-events-none');
    view.rerender(
      <Provider store={store}>
        <CelebrationLayer />
      </Provider>,
    );
    act(() => vi.advanceTimersByTime(4000));
    expect(screen.queryByText('Hurray!')).not.toBeInTheDocument();
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });

  it('leaves nothing running when unmounted, or behind after signing out', async () => {
    vi.useFakeTimers();
    const view = show();
    act(() => void run(celebrate({ size: 'small' })));
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
    await run(logoutUser());
    expect(selectCelebration(store.getState())).toBeNull();
  });
});
