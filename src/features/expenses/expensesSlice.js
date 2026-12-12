import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { expenseService } from '../../services/expenseService';
import { toSerializableError } from '../../utils/apiErrors';
import { logoutUser, sessionExpired } from '../auth/authSlice';
import { isAffected, remoteDataChanged } from '../realtime/realtimeActions';
import { fetchTrip, tripAccessLost } from '../trips/tripsSlice';

/*
 * Expenses are server data. `entities` holds every expense we've loaded (list
 * rows and detail views share it, so an edit shows everywhere at once). Each
 * trip keeps one list (remembering the query it was loaded for) and its
 * summary; after any create/update/delete those are marked `stale` and the
 * open view refetches. Responses that arrive after a newer request for the
 * same list are ignored, so switching filters or trips never shows old rows.
 * Nothing is persisted to localStorage.
 *
 * Splits (Phase 5) live in `splits`, separate from the expense entities (list
 * rows don't carry them). They are always the server's calculated result:
 * seeded from detail/create/update responses and refreshed after edits.
 */

export const listKey = (tripId, query = {}) =>
  JSON.stringify([tripId, ...Object.keys(query).sort().map((k) => [k, query[k]])]);

const emptyList = Object.freeze({ key: null, ids: [], total: 0, page: 1, pages: 0, status: 'idle', error: null, stale: false, requestId: null });
const emptySummary = Object.freeze({ data: null, status: 'idle', error: null, stale: false });
const emptyTrip = () => ({ list: { ...emptyList }, summary: { ...emptySummary } });

const initialState = {
  categories: { items: [], status: 'idle', error: null },
  byTrip: {},
  entities: {},
  details: {}, // id -> { status, error }
  history: {}, // id -> { items, total, status, error, stale }
  splits: {}, // expense id -> { data, status, error, stale }
  splitHistory: {}, // expense id -> { items, total, status, error, stale }
  recalculating: {}, // expense id -> true while a recalculation request runs
};

const withErrors = (fn) => async (arg, thunkApi) => {
  try {
    return await fn(arg, thunkApi);
  } catch (error) {
    return thunkApi.rejectWithValue(toSerializableError(error));
  }
};

export const fetchExpenseCategories = createAsyncThunk(
  'expenses/fetchCategories',
  withErrors(({ tripId }) => expenseService.categories(tripId)),
  {
    condition: (_arg, { getState }) => {
      const { status } = getState().expenses.categories;
      return status !== 'loading' && status !== 'succeeded';
    },
  },
);

export const fetchExpenses = createAsyncThunk(
  'expenses/fetchList',
  withErrors(({ tripId, query }) => expenseService.list(tripId, query)),
  {
    condition: ({ tripId, query = {}, force = false }, { getState }) => {
      const list = getState().expenses.byTrip[tripId]?.list;
      if (!list || list.key !== listKey(tripId, query)) return true;
      if (list.status === 'loading') return list.stale; // changed again meanwhile: supersede
      return force || list.stale || list.status !== 'succeeded';
    },
  },
);

export const fetchExpenseSummary = createAsyncThunk(
  'expenses/fetchSummary',
  withErrors(({ tripId }) => expenseService.summary(tripId)),
  {
    condition: ({ tripId, force = false }, { getState }) => {
      const summary = getState().expenses.byTrip[tripId]?.summary;
      if (!summary) return true;
      if (summary.status === 'loading') return summary.stale;
      return force || summary.stale || summary.status !== 'succeeded';
    },
  },
);

export const fetchExpense = createAsyncThunk(
  'expenses/fetchOne',
  withErrors(({ tripId, id }) => expenseService.get(tripId, id)),
  { condition: ({ id }, { getState }) => getState().expenses.details[id]?.status !== 'loading' },
);

export const fetchExpenseHistory = createAsyncThunk(
  'expenses/fetchHistory',
  withErrors(({ tripId, id }) => expenseService.history(tripId, id, { pageSize: 50 })),
  {
    condition: ({ id, force = false }, { getState }) => {
      const entry = getState().expenses.history[id];
      if (!entry) return true;
      if (entry.status === 'loading') return false;
      return force || entry.stale || entry.status !== 'succeeded';
    },
  },
);

export const createExpense = createAsyncThunk(
  'expenses/create',
  withErrors(({ tripId, payload, idempotencyKey }) => expenseService.create(tripId, payload, idempotencyKey)),
);
export const updateExpense = createAsyncThunk(
  'expenses/update',
  withErrors(({ tripId, id, changes }) => expenseService.update(tripId, id, changes)),
);
export const deleteExpense = createAsyncThunk(
  'expenses/delete',
  withErrors(({ tripId, id }) => expenseService.remove(tripId, id)),
);

export const fetchExpenseSplit = createAsyncThunk(
  'expenses/fetchSplit',
  withErrors(({ tripId, id }) => expenseService.split(tripId, id)),
  {
    condition: ({ id, force = false }, { getState }) => {
      const entry = getState().expenses.splits[id];
      if (!entry) return true;
      if (entry.status === 'loading') return false;
      return force || entry.stale || entry.status !== 'succeeded';
    },
  },
);

export const fetchSplitHistory = createAsyncThunk(
  'expenses/fetchSplitHistory',
  withErrors(({ tripId, id }) => expenseService.splitHistory(tripId, id, { pageSize: 20 })),
  {
    condition: ({ id, force = false }, { getState }) => {
      const entry = getState().expenses.splitHistory[id];
      if (!entry) return true;
      if (entry.status === 'loading') return false;
      return force || entry.stale || entry.status !== 'succeeded';
    },
  },
);

export const recalculateSplit = createAsyncThunk(
  'expenses/recalculate',
  withErrors(({ tripId, id }) => expenseService.recalculate(tripId, id)),
  // One request at a time per expense (double clicks do nothing).
  { condition: ({ id }, { getState }) => !getState().expenses.recalculating[id] },
);

// --- Reducer ------------------------------------------------------------------------------

function tripState(state, tripId) {
  if (!state.byTrip[tripId]) state.byTrip[tripId] = emptyTrip();
  return state.byTrip[tripId];
}

function markTripStale(state, tripId) {
  const trip = state.byTrip[tripId];
  if (!trip) return;
  trip.list.stale = true;
  trip.summary.stale = true;
}

function forgetTrip(state, tripId) {
  delete state.byTrip[tripId];
  Object.entries(state.entities).forEach(([id, expense]) => {
    if (expense.trip_id === tripId) {
      delete state.entities[id];
      delete state.details[id];
      delete state.history[id];
      delete state.splits[id];
      delete state.splitHistory[id];
    }
  });
}

function upsert(state, expense) {
  state.entities[expense.id] = expense;
  state.details[expense.id] = { status: 'succeeded', error: null };
  if (expense.split) {
    const previous = state.splits[expense.id]?.data;
    state.splits[expense.id] = { data: expense.split, status: 'succeeded', error: null, stale: false };
    // A new revision means the calculation history has a new entry.
    if (state.splitHistory[expense.id] && previous?.revision !== expense.split.revision) state.splitHistory[expense.id].stale = true;
  }
}

const expensesSlice = createSlice({
  name: 'expenses',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchExpenseCategories.pending, (state) => {
        state.categories.status = 'loading';
        state.categories.error = null;
      })
      .addCase(fetchExpenseCategories.fulfilled, (state, { payload }) => {
        state.categories = { items: payload.items, status: 'succeeded', error: null };
      })
      .addCase(fetchExpenseCategories.rejected, (state, { payload, error }) => {
        state.categories.status = 'failed';
        state.categories.error = payload ?? { message: error.message };
      })

      .addCase(fetchExpenses.pending, (state, { meta }) => {
        const list = tripState(state, meta.arg.tripId).list;
        const key = listKey(meta.arg.tripId, meta.arg.query);
        if (list.key !== key) Object.assign(list, { ...emptyList, key }); // new query: no stale rows
        list.status = 'loading';
        list.stale = false;
        list.error = null;
        list.requestId = meta.requestId;
      })
      .addCase(fetchExpenses.fulfilled, (state, { payload, meta }) => {
        const list = state.byTrip[meta.arg.tripId]?.list;
        if (!list || list.requestId !== meta.requestId) return; // superseded
        payload.items.forEach((expense) => {
          state.entities[expense.id] = expense;
        });
        Object.assign(list, {
          ids: payload.items.map((e) => e.id),
          total: payload.total,
          page: payload.page,
          pages: payload.pages,
          status: 'succeeded',
          error: null,
          requestId: null,
        });
      })
      .addCase(fetchExpenses.rejected, (state, { payload, error, meta }) => {
        const list = state.byTrip[meta.arg.tripId]?.list;
        if (!list || list.requestId !== meta.requestId) return;
        list.status = 'failed';
        list.error = payload ?? { message: error.message };
        list.requestId = null;
      })

      .addCase(fetchExpenseSummary.pending, (state, { meta }) => {
        const summary = tripState(state, meta.arg.tripId).summary;
        Object.assign(summary, { status: 'loading', error: null, stale: false, requestId: meta.requestId });
      })
      .addCase(fetchExpenseSummary.fulfilled, (state, { payload, meta }) => {
        const { summary } = tripState(state, meta.arg.tripId);
        if (summary.requestId && summary.requestId !== meta.requestId) return; // superseded
        Object.assign(summary, { data: payload, status: 'succeeded', error: null });
      })
      .addCase(fetchExpenseSummary.rejected, (state, { payload, error, meta }) => {
        const { summary } = tripState(state, meta.arg.tripId);
        if (summary.requestId && summary.requestId !== meta.requestId) return;
        summary.status = 'failed';
        summary.error = payload ?? { message: error.message };
      })

      .addCase(fetchExpense.pending, (state, { meta }) => {
        state.details[meta.arg.id] = { status: 'loading', error: null };
      })
      .addCase(fetchExpense.fulfilled, (state, { payload }) => {
        upsert(state, payload);
      })
      .addCase(fetchExpense.rejected, (state, { payload, error, meta }) => {
        state.details[meta.arg.id] = { status: 'failed', error: payload ?? { message: error.message } };
        if (payload?.status === 404) delete state.entities[meta.arg.id];
      })

      .addCase(fetchExpenseHistory.pending, (state, { meta }) => {
        const entry = state.history[meta.arg.id] ?? { items: [], total: 0 };
        state.history[meta.arg.id] = { ...entry, status: 'loading', error: null, stale: false, remote: false };
      })
      .addCase(fetchExpenseHistory.fulfilled, (state, { payload, meta }) => {
        state.history[meta.arg.id] = { items: payload.items, total: payload.total, status: 'succeeded', error: null, stale: false };
      })
      .addCase(fetchExpenseHistory.rejected, (state, { payload, error, meta }) => {
        const entry = state.history[meta.arg.id] ?? { items: [], total: 0 };
        state.history[meta.arg.id] = { ...entry, status: 'failed', error: payload ?? { message: error.message } };
      })

      .addCase(fetchExpenseSplit.pending, (state, { meta }) => {
        const entry = state.splits[meta.arg.id] ?? { data: null };
        state.splits[meta.arg.id] = { ...entry, status: 'loading', error: null, stale: false };
      })
      .addCase(fetchExpenseSplit.fulfilled, (state, { payload, meta }) => {
        state.splits[meta.arg.id] = { data: payload, status: 'succeeded', error: null, stale: false };
      })
      .addCase(fetchExpenseSplit.rejected, (state, { payload, error, meta }) => {
        const entry = state.splits[meta.arg.id] ?? { data: null };
        state.splits[meta.arg.id] = { ...entry, status: 'failed', error: payload ?? { message: error.message } };
      })

      .addCase(fetchSplitHistory.pending, (state, { meta }) => {
        const entry = state.splitHistory[meta.arg.id] ?? { items: [], total: 0 };
        state.splitHistory[meta.arg.id] = { ...entry, status: 'loading', error: null, stale: false };
      })
      .addCase(fetchSplitHistory.fulfilled, (state, { payload, meta }) => {
        state.splitHistory[meta.arg.id] = { items: payload.items, total: payload.total, status: 'succeeded', error: null, stale: false };
      })
      .addCase(fetchSplitHistory.rejected, (state, { payload, error, meta }) => {
        const entry = state.splitHistory[meta.arg.id] ?? { items: [], total: 0 };
        state.splitHistory[meta.arg.id] = { ...entry, status: 'failed', error: payload ?? { message: error.message } };
      })

      .addCase(recalculateSplit.pending, (state, { meta }) => {
        state.recalculating[meta.arg.id] = true;
      })
      .addCase(recalculateSplit.fulfilled, (state, { payload, meta }) => {
        delete state.recalculating[meta.arg.id];
        state.splits[meta.arg.id] = { data: payload.split, status: 'succeeded', error: null, stale: false };
        if (payload.recalculated) {
          if (state.splitHistory[meta.arg.id]) state.splitHistory[meta.arg.id].stale = true;
          if (state.history[meta.arg.id]) state.history[meta.arg.id].stale = true;
        }
      })
      .addCase(recalculateSplit.rejected, (state, { meta }) => {
        delete state.recalculating[meta.arg.id];
      })

      .addCase(createExpense.fulfilled, (state, { payload, meta }) => {
        upsert(state, payload);
        markTripStale(state, meta.arg.tripId);
      })
      .addCase(updateExpense.fulfilled, (state, { payload, meta }) => {
        upsert(state, payload);
        markTripStale(state, meta.arg.tripId);
        if (state.history[payload.id]) state.history[payload.id].stale = true;
      })
      .addCase(updateExpense.rejected, (state, { payload, meta }) => {
        // Someone else changed or deleted it: make the open views reload.
        if (payload?.code === 'expense_modified' || payload?.status === 404) {
          markTripStale(state, meta.arg.tripId);
          if (state.history[meta.arg.id]) state.history[meta.arg.id].stale = true;
          if (state.splits[meta.arg.id]) state.splits[meta.arg.id].stale = true;
        }
      })
      .addCase(deleteExpense.fulfilled, (state, { meta }) => {
        const { tripId, id } = meta.arg;
        delete state.entities[id];
        state.details[id] = { status: 'deleted', error: null };
        delete state.history[id];
        delete state.splits[id];
        delete state.splitHistory[id];
        const trip = state.byTrip[tripId];
        if (trip) {
          trip.list.ids = trip.list.ids.filter((x) => x !== id);
          trip.list.total = Math.max(0, trip.list.total - 1);
        }
        markTripStale(state, tripId);
      })

      // Other members' changes. The expenses themselves are only marked through their
      // history: an open details page refetches, an edit form keeps the version it loaded.
      .addCase(remoteDataChanged, (state, { payload }) => {
        Object.keys(state.byTrip).forEach((id) => isAffected(payload, id) && markTripStale(state, id));
        Object.values(state.entities).forEach((expense) => {
          if (!isAffected(payload, expense.trip_id)) return;
          [state.history, state.splits, state.splitHistory].forEach((cache) => {
            if (cache[expense.id]) cache[expense.id].stale = true;
          });
          if (state.history[expense.id]) state.history[expense.id].remote = true;
        });
      })
      .addCase(tripAccessLost, (state, { payload: tripId }) => forgetTrip(state, tripId))
      .addCase(fetchTrip.rejected, (state, { meta, payload }) => {
        if (payload?.status === 404) forgetTrip(state, meta.arg);
      })
      .addCase(logoutUser.fulfilled, () => initialState)
      .addCase(sessionExpired, () => initialState);

    // A 404 on any trip-scoped read means we lost access to the trip.
    [fetchExpenses, fetchExpenseSummary].forEach((thunk) => {
      builder.addMatcher(thunk.rejected.match, (state, { payload, meta }) => {
        if (payload?.status === 404 && payload?.code === 'trip_not_found') forgetTrip(state, meta.arg.tripId);
      });
    });
  },
});

export default expensesSlice.reducer;

// --- Selectors ----------------------------------------------------------------------------------

const IDLE_LIST = emptyList;
const IDLE_SUMMARY = emptySummary;
const IDLE_DETAIL = Object.freeze({ status: 'idle', error: null });
const IDLE_HISTORY = Object.freeze({ items: [], total: 0, status: 'idle', error: null, stale: false });

export const selectExpenseCategories = (state) => state.expenses.categories;
export const selectExpenseList = (tripId) => (state) => state.expenses.byTrip[tripId]?.list ?? IDLE_LIST;
export const selectExpenseSummary = (tripId) => (state) => state.expenses.byTrip[tripId]?.summary ?? IDLE_SUMMARY;
export const selectExpenseById = (id) => (state) => state.expenses.entities[id];
export const selectExpenseDetail = (id) => (state) => state.expenses.details[id] ?? IDLE_DETAIL;
export const selectExpenseHistory = (id) => (state) => state.expenses.history[id] ?? IDLE_HISTORY;
export const selectExpenseEntities = (state) => state.expenses.entities;

const IDLE_SPLIT = Object.freeze({ data: null, status: 'idle', error: null, stale: false });
export const selectExpenseSplit = (id) => (state) => state.expenses.splits[id] ?? IDLE_SPLIT;
export const selectSplitHistory = (id) => (state) => state.expenses.splitHistory[id] ?? IDLE_HISTORY;
export const selectRecalculating = (id) => (state) => Boolean(state.expenses.recalculating[id]);
