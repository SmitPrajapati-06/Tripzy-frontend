import { isAnyOf } from '@reduxjs/toolkit';
import { createCelebrationLog } from '../../services/celebrationLog';
import { reportService } from '../../services/reportService';
import { settlementService } from '../../services/settlementService';
import { createExpense, updateExpense } from '../expenses/expensesSlice';
import { acceptInvitation, acceptMyInvitation, inviteMembers } from '../members/membersSlice';
import { confirmSettlement, createSettlement } from '../settlements/settlementsSlice';
import { changeTripStatus, createTrip, updateTrip } from '../trips/tripsSlice';
import { celebrate } from './celebrationSlice';

/*
 * What gets celebrated, all in one place.
 *
 * Every celebration starts from a request of the user's own that the server has accepted
 * (a thunk's `fulfilled`), never from a page being shown, refreshed or rendered again.
 * The log then makes sure that one event is celebrated once.
 */

export const MESSAGES = {
  tripCompleted: 'Trip completed! Memories made!',
  tripCompletedSettled: 'Trip completed! Memories made, expenses settled!',
  settled: 'Payment settled successfully!',
  allSettled: 'Payment settled successfully! Everyone on this trip is all square.',
  budget: 'Perfect match! Your spending reached the planned budget.',
};

/** Nobody owes anybody anything, according to the server. Unsure counts as no. */
async function everyoneSettled(tripId) {
  try {
    const { integrity, summary, members } = await settlementService.balances(tripId);
    return integrity.ok && summary.expense_count > 0 && summary.pending_count === 0 && members.every((m) => m.status === 'settled');
  } catch {
    return false;
  }
}

/** The budget, in paise, if spending comes to exactly that. The server adds up and compares. */
async function matchedBudget(tripId) {
  try {
    const { budget } = await reportService.budget(tripId);
    return budget.status === 'exact' && budget.actual_minor === budget.budget_minor ? budget.budget_minor : null;
  } catch {
    return null;
  }
}

export function listenForCelebrations(listener) {
  const log = createCelebrationLog();
  const start = (matcher, effect) => listener.startListening({ matcher, effect });

  /** Celebrate `event`, unless this person already has. */
  const once = (api, event, celebration) => {
    const me = api.getState().user.current?.id;
    if (me && log.claim(`${me}:${event}`)) api.dispatch(celebrate(celebration));
  };

  start(createTrip.fulfilled.match, ({ payload }, api) => once(api, `trip-created:${payload.id}`, { size: 'small' }));

  start(changeTripStatus.fulfilled.match, async ({ payload }, api) => {
    if (payload.status !== 'completed') return;
    const settled = await everyoneSettled(payload.id);
    once(api, `trip-completed:${payload.id}`, { size: 'big', message: settled ? MESSAGES.tripCompletedSettled : MESSAGES.tripCompleted });
  });

  // A payment counts once its receiver has confirmed it, or when they recorded it themselves.
  start(isAnyOf(confirmSettlement.fulfilled, createSettlement.fulfilled), async ({ payload, meta }, api) => {
    if (payload?.status !== 'confirmed') return;
    const { tripId } = meta.arg;
    const last = await everyoneSettled(tripId);
    once(api, `settled:${payload.id}`, last ? { size: 'small', message: MESSAGES.allSettled } : { size: 'sparkle', message: MESSAGES.settled });
  });

  // Only what can change the sum or the budget. An edited title can't reach it.
  const budgetOf = (trip) => Number(trip?.estimated_budget) > 0;
  const checkBudget = async (tripId, api) => {
    const budget = await matchedBudget(tripId);
    if (budget !== null) once(api, `budget:${tripId}:${budget}`, { size: 'big', message: MESSAGES.budget });
  };
  start(isAnyOf(createExpense.fulfilled, updateExpense.fulfilled), async ({ type, meta }, api) => {
    const { tripId, changes } = meta.arg;
    if (type === updateExpense.fulfilled.type && changes?.amount_minor === undefined) return;
    if (budgetOf(api.getState().trips.entities[tripId])) await checkBudget(tripId, api);
  });
  start(updateTrip.fulfilled.match, async ({ payload, meta }, api) => {
    if (meta.arg.changes?.estimated_budget !== undefined && budgetOf(payload)) await checkBudget(payload.id, api);
  });

  start(inviteMembers.fulfilled.match, ({ payload, meta }, api) => {
    if (payload.invited > 0) once(api, `invited:${meta.requestId}`, { size: 'sparkle' });
  });
  start(isAnyOf(acceptInvitation.fulfilled, acceptMyInvitation.fulfilled), ({ payload }, api) => {
    if (payload?.trip_id) once(api, `joined:${payload.trip_id}`, { size: 'small' });
  });
}
