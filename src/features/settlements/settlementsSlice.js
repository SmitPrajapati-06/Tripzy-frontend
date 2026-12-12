import { createAsyncThunk, createSlice, isAnyOf } from '@reduxjs/toolkit';
import { settlementService } from '../../services/settlementService';
import { toSerializableError } from '../../utils/apiErrors';
import { logoutUser, sessionExpired } from '../auth/authSlice';
import { isAffected, remoteDataChanged } from '../realtime/realtimeActions';
import { fetchTrip, tripAccessLost } from '../trips/tripsSlice';
import { createExpense, deleteExpense, recalculateSplit, updateExpense } from '../expenses/expensesSlice';

/*
 * Balances and settlements are server data, per trip:
 *   balances     the server's calculated balances + integrity report
 *   suggestions  the server's suggested payments (409 when balances are inconsistent)
 *   incoming     payments waiting for *my* confirmation
 *   history      one paginated, filtered list (remembers the query it was loaded for)
 * Any settlement action, and any expense change or recalculation, marks the
 * whole trip `stale` so the open page refetches. So do live updates about
 * other members' actions; the page also polls while visible, in case the live
 * connection is down.
 * A failed refresh keeps the last data and records the error, so the page can
 * say it is showing older numbers instead of going blank. Nothing is cached in
 * localStorage, and no balance is ever calculated here.
 */

export const historyKey = (tripId, query = {}) =>
  JSON.stringify([tripId, ...Object.keys(query).sort().map((k) => [k, query[k]])]);

const emptyResource = () => ({ data: null, status: 'idle', error: null, stale: false, updatedAt: null });
const emptyList = () => ({ key: null, items: [], total: 0, page: 1, pages: 0, status: 'idle', error: null, stale: false, requestId: null });
const emptyTrip = () => ({ balances: emptyResource(), suggestions: emptyResource(), incoming: emptyList(), history: emptyList() });

const initialState = { byTrip: {}, busy: {} }; // busy: settlement id -> action name while a request runs

const withErrors = (fn) => async (arg, thunkApi) => {
  try {
    return await fn(arg, thunkApi);
  } catch (error) {
    return thunkApi.rejectWithValue(toSerializableError(error));
  }
};

const resourceCondition = (name) => ({ tripId, force = false }, { getState }) => {
  const entry = getState().settlements.byTrip[tripId]?.[name];
  if (!entry) return true;
  if (entry.status === 'loading') return entry.stale; // changed again meanwhile: supersede
  return force || entry.stale || entry.status !== 'succeeded';
};

const listCondition = (name) => ({ tripId, query = {}, force = false }, { getState }) => {
  const list = getState().settlements.byTrip[tripId]?.[name];
  if (!list || list.key !== historyKey(tripId, query)) return true;
  if (list.status === 'loading') return list.stale;
  return force || list.stale || list.status !== 'succeeded';
};

export const fetchBalances = createAsyncThunk(
  'settlements/fetchBalances',
  withErrors(({ tripId }) => settlementService.balances(tripId)),
  { condition: resourceCondition('balances') },
);
export const fetchSuggestions = createAsyncThunk(
  'settlements/fetchSuggestions',
  withErrors(({ tripId }) => settlementService.suggestions(tripId)),
  { condition: resourceCondition('suggestions') },
);
export const fetchIncoming = createAsyncThunk(
  'settlements/fetchIncoming',
  withErrors(({ tripId, query }) => settlementService.list(tripId, query)),
  { condition: listCondition('incoming') },
);
export const fetchHistory = createAsyncThunk(
  'settlements/fetchHistory',
  withErrors(({ tripId, query }) => settlementService.list(tripId, query)),
  { condition: listCondition('history') },
);

export const createSettlement = createAsyncThunk(
  'settlements/create',
  withErrors(({ tripId, payload, idempotencyKey }) => settlementService.create(tripId, payload, idempotencyKey)),
);

const notBusy = ({ id }, { getState }) => !getState().settlements.busy[id]; // double clicks do nothing
export const confirmSettlement = createAsyncThunk(
  'settlements/confirm',
  withErrors(({ tripId, id }) => settlementService.confirm(tripId, id)),
  { condition: notBusy },
);
export const rejectSettlement = createAsyncThunk(
  'settlements/reject',
  withErrors(({ tripId, id, reason }) => settlementService.reject(tripId, id, reason)),
  { condition: notBusy },
);
export const cancelSettlement = createAsyncThunk(
  'settlements/cancel',
  withErrors(({ tripId, id, reason }) => settlementService.cancel(tripId, id, reason)),
  { condition: notBusy },
);

// --- Reducer ---------------------------------------------------------------------------------

function tripState(state, tripId) {
  if (!state.byTrip[tripId]) state.byTrip[tripId] = emptyTrip();
  return state.byTrip[tripId];
}

function markStale(state, tripId) {
  const trip = state.byTrip[tripId];
  if (!trip) return;
  trip.balances.stale = true;
  trip.suggestions.stale = true;
  trip.incoming.stale = true;
  trip.history.stale = true;
}

/** Show the updated row at once in any loaded list (the refetch follows). */
function replaceRow(state, tripId, settlement) {
  const trip = state.byTrip[tripId];
  if (!trip) return;
  [trip.incoming, trip.history].forEach((list) => {
    list.items = list.items.map((s) => (s.id === settlement.id ? settlement : s));
  });
}

function addResourceCases(builder, thunk, name) {
  builder
    .addCase(thunk.pending, (state, { meta }) => {
      const entry = tripState(state, meta.arg.tripId)[name];
      entry.status = 'loading';
      entry.stale = false;
      entry.requestId = meta.requestId;
    })
    .addCase(thunk.fulfilled, (state, { payload, meta }) => {
      const entry = tripState(state, meta.arg.tripId)[name];
      if (entry.requestId && entry.requestId !== meta.requestId) return; // superseded
      Object.assign(entry, { data: payload, status: 'succeeded', error: null, updatedAt: Date.now() });
    })
    .addCase(thunk.rejected, (state, { payload, error, meta }) => {
      const entry = tripState(state, meta.arg.tripId)[name];
      if (entry.requestId && entry.requestId !== meta.requestId) return;
      entry.status = 'failed';
      entry.error = payload ?? { message: error.message };
      // Suggestions can't be trusted once the server reports inconsistent balances.
      if (name === 'suggestions' && payload?.code === 'balances_inconsistent') entry.data = null;
    });
}

function addListCases(builder, thunk, name) {
  builder
    .addCase(thunk.pending, (state, { meta }) => {
      const list = tripState(state, meta.arg.tripId)[name];
      const key = historyKey(meta.arg.tripId, meta.arg.query);
      if (list.key !== key) Object.assign(list, { ...emptyList(), key }); // new query: no stale rows
      list.status = 'loading';
      list.stale = false;
      list.requestId = meta.requestId;
    })
    .addCase(thunk.fulfilled, (state, { payload, meta }) => {
      const list = state.byTrip[meta.arg.tripId]?.[name];
      if (!list || list.requestId !== meta.requestId) return; // superseded by a newer request
      Object.assign(list, {
        items: payload.items,
        total: payload.total,
        page: payload.page,
        pages: payload.pages,
        awaiting: payload.awaiting_my_confirmation,
        status: 'succeeded',
        error: null,
        requestId: null,
      });
    })
    .addCase(thunk.rejected, (state, { payload, error, meta }) => {
      const list = state.byTrip[meta.arg.tripId]?.[name];
      if (!list || list.requestId !== meta.requestId) return;
      list.status = 'failed';
      list.error = payload ?? { message: error.message };
      list.requestId = null;
    });
}

function forgetTrip(state, tripId) {
  delete state.byTrip[tripId];
}

const settlementsSlice = createSlice({
  name: 'settlements',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    addResourceCases(builder, fetchBalances, 'balances');
    addResourceCases(builder, fetchSuggestions, 'suggestions');
    addListCases(builder, fetchIncoming, 'incoming');
    addListCases(builder, fetchHistory, 'history');

    [confirmSettlement, rejectSettlement, cancelSettlement].forEach((thunk) => {
      builder
        .addCase(thunk.pending, (state, { meta }) => {
          state.busy[meta.arg.id] = thunk.typePrefix.split('/')[1];
        })
        .addCase(thunk.fulfilled, (state, { payload, meta }) => {
          delete state.busy[meta.arg.id];
          replaceRow(state, meta.arg.tripId, payload);
          markStale(state, meta.arg.tripId);
        })
        .addCase(thunk.rejected, (state, { payload, meta }) => {
          delete state.busy[meta.arg.id];
          // Someone else acted first (or it changed): reload so the page shows the truth.
          if (payload?.status === 409 || payload?.status === 404) markStale(state, meta.arg.tripId);
        });
    });

    builder
      .addCase(createSettlement.fulfilled, (state, { meta }) => markStale(state, meta.arg.tripId))
      .addCase(createSettlement.rejected, (state, { payload, meta }) => {
        if (payload?.status === 409 || payload?.status === 422) markStale(state, meta.arg.tripId);
      })
      // Expense changes move balances (Phase 4/5 actions).
      .addMatcher(isAnyOf(createExpense.fulfilled, updateExpense.fulfilled, deleteExpense.fulfilled), (state, { meta }) =>
        markStale(state, meta.arg.tripId),
      )
      .addMatcher(recalculateSplit.fulfilled.match, (state, { payload, meta }) => {
        if (payload.recalculated) markStale(state, meta.arg.tripId);
      })
      .addMatcher(remoteDataChanged.match, (state, { payload }) => {
        Object.keys(state.byTrip).forEach((id) => isAffected(payload, id) && markStale(state, id));
      })
      .addMatcher(tripAccessLost.match, (state, { payload: tripId }) => forgetTrip(state, tripId))
      .addMatcher(fetchTrip.rejected.match, (state, { meta, payload }) => {
        if (payload?.status === 404) forgetTrip(state, meta.arg);
      })
      .addMatcher(isAnyOf(logoutUser.fulfilled, sessionExpired), () => initialState);
  },
});

export default settlementsSlice.reducer;

// --- Selectors ----------------------------------------------------------------------------------

const IDLE_TRIP = Object.freeze(emptyTrip());
export const selectSettlementsTrip = (tripId) => (state) => state.settlements.byTrip[tripId] ?? IDLE_TRIP;
export const selectBalances = (tripId) => (state) => (state.settlements.byTrip[tripId] ?? IDLE_TRIP).balances;
export const selectSuggestions = (tripId) => (state) => (state.settlements.byTrip[tripId] ?? IDLE_TRIP).suggestions;
export const selectIncoming = (tripId) => (state) => (state.settlements.byTrip[tripId] ?? IDLE_TRIP).incoming;
export const selectHistory = (tripId) => (state) => (state.settlements.byTrip[tripId] ?? IDLE_TRIP).history;
export const selectSettlementBusy = (id) => (state) => state.settlements.busy[id] ?? null;
