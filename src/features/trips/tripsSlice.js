import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { tripService } from '../../services/tripService';
import { toSerializableError } from '../../utils/apiErrors';
import { logoutUser, sessionExpired } from '../auth/authSlice';
import { isAffected, remoteDataChanged } from '../realtime/realtimeActions';

/*
 * One normalised cache of trips (`entities`) feeds every view, so editing,
 * archiving or changing a trip's status updates the list, dashboard and detail
 * page at once. Lists remember the query they were loaded for and are marked
 * `stale` after any mutation so the next visit refetches from the server.
 */

const emptyList = { key: null, ids: [], total: 0, page: 1, pages: 0, status: 'idle', error: null, stale: false, requestId: null };

const initialState = {
  entities: {},
  lists: { main: { ...emptyList }, archived: { ...emptyList }, recent: { ...emptyList } },
  details: {}, // id -> { status, error }
  stats: { data: null, status: 'idle', stale: false },
};

export const listKey = (query = {}) =>
  JSON.stringify(Object.keys(query).sort().map((k) => [k, query[k]]));

const withErrors = (fn) => async (arg, thunkApi) => {
  try {
    return await fn(arg, thunkApi);
  } catch (error) {
    return thunkApi.rejectWithValue(toSerializableError(error));
  }
};

/** Skip a request when the same query is already loading or loaded and fresh. */
const listCondition =
  (listName) =>
  ({ query = {}, force = false } = {}, { getState }) => {
    const list = getState().trips.lists[listName];
    if (list.key !== listKey(query)) return true;
    if (list.status === 'loading') return list.stale; // changed again meanwhile: supersede
    return force || list.stale || list.status !== 'succeeded';
  };

const makeListThunk = (listName, request) =>
  createAsyncThunk(
    `trips/fetch_${listName}`,
    withErrors(({ query = {} } = {}) => request(query)),
    { condition: listCondition(listName) },
  );

export const fetchTrips = makeListThunk('main', (query) => tripService.list(query));
export const fetchArchivedTrips = makeListThunk('archived', (query) => tripService.listArchived(query));
export const fetchRecentTrips = makeListThunk('recent', (query) => tripService.list(query));

export const fetchTripStats = createAsyncThunk('trips/fetchStats', withErrors(() => tripService.stats()), {
  condition: ({ force = false } = {}, { getState }) => {
    const { status, stale } = getState().trips.stats;
    if (status === 'loading') return stale;
    return force || stale || status !== 'succeeded';
  },
});

export const fetchTrip = createAsyncThunk('trips/fetchOne', withErrors((id) => tripService.get(id)), {
  condition: (id, { getState }) => {
    const detail = getState().trips.details[id];
    return detail?.status !== 'loading' || Boolean(detail.stale);
  },
});

export const createTrip = createAsyncThunk(
  'trips/create',
  withErrors(({ values, idempotencyKey }) => tripService.create(values, idempotencyKey)),
);

export const updateTrip = createAsyncThunk(
  'trips/update',
  withErrors(({ id, changes, version }) => tripService.update(id, version ? { ...changes, version } : changes)),
);

export const changeTripStatus = createAsyncThunk(
  'trips/changeStatus',
  withErrors(({ id, status }) => tripService.changeStatus(id, status)),
);

export const archiveTrip = createAsyncThunk('trips/archive', withErrors((id) => tripService.archive(id)));
export const restoreTrip = createAsyncThunk('trips/restore', withErrors((id) => tripService.restore(id)));
export const deleteTrip = createAsyncThunk('trips/delete', withErrors((id) => tripService.remove(id)));

const LIST_FOR = {
  [fetchTrips.typePrefix]: 'main',
  [fetchArchivedTrips.typePrefix]: 'archived',
  [fetchRecentTrips.typePrefix]: 'recent',
};

function markEverythingStale(state) {
  Object.values(state.lists).forEach((list) => {
    list.stale = true;
  });
  state.stats.stale = true;
}

function upsert(state, trip) {
  state.entities[trip.id] = trip;
  state.details[trip.id] = { status: 'succeeded', error: null };
}

const tripsSlice = createSlice({
  name: 'trips',
  initialState,
  reducers: {
    invalidateTrips: markEverythingStale,
    /** The user left or was removed from a trip: drop every cached copy of it. */
    tripAccessLost: (state, { payload: id }) => {
      delete state.entities[id];
      state.details[id] = { status: 'failed', error: { status: 404, code: 'trip_not_found', message: 'Trip not found.' } };
      Object.values(state.lists).forEach((list) => {
        list.ids = list.ids.filter((tripId) => tripId !== id);
      });
      markEverythingStale(state);
    },
  },
  extraReducers: (builder) => {
    Object.entries(LIST_FOR).forEach(([prefix, name]) => {
      builder
        .addCase(`${prefix}/pending`, (state, { meta }) => {
          const list = state.lists[name];
          const key = listKey(meta.arg?.query);
          if (list.key !== key) {
            // New query: drop old ids so stale results never flash under new filters.
            Object.assign(list, { ...emptyList, key });
          }
          list.status = 'loading';
          list.stale = false;
          list.error = null;
          list.requestId = meta.requestId;
        })
        .addCase(`${prefix}/fulfilled`, (state, { payload, meta }) => {
          const list = state.lists[name];
          if (list.requestId !== meta.requestId) return; // an older, superseded response
          payload.items.forEach((trip) => {
            state.entities[trip.id] = trip;
          });
          Object.assign(list, {
            ids: payload.items.map((t) => t.id),
            total: payload.total,
            page: payload.page,
            pages: payload.pages,
            status: 'succeeded',
            error: null,
            requestId: null,
          });
        })
        .addCase(`${prefix}/rejected`, (state, { payload, error, meta }) => {
          const list = state.lists[name];
          if (list.requestId !== meta.requestId) return;
          list.status = 'failed';
          list.error = payload ?? { message: error.message };
          list.requestId = null;
        });
    });

    builder
      .addCase(fetchTripStats.pending, (state) => {
        state.stats.status = 'loading';
        state.stats.stale = false;
      })
      .addCase(fetchTripStats.fulfilled, (state, { payload }) => {
        state.stats = { ...state.stats, data: payload, status: 'succeeded' };
      })
      .addCase(fetchTripStats.rejected, (state) => {
        state.stats.status = 'failed';
      })
      .addCase(fetchTrip.pending, (state, { meta }) => {
        state.details[meta.arg] = { status: 'loading', error: null };
      })
      .addCase(fetchTrip.fulfilled, (state, { payload }) => {
        upsert(state, payload);
      })
      .addCase(fetchTrip.rejected, (state, { meta, payload, error }) => {
        state.details[meta.arg] = { status: 'failed', error: payload ?? { message: error.message } };
        if (payload?.status === 404) delete state.entities[meta.arg];
      })
      .addCase(deleteTrip.fulfilled, (state, { meta }) => {
        // The entity stays until the page navigates away (so nothing unmounts
        // mid-action); every list drops it and a later fetch returns 404.
        state.details[meta.arg] = { status: 'deleted', error: null };
        Object.values(state.lists).forEach((list) => {
          list.ids = list.ids.filter((id) => id !== meta.arg);
        });
        markEverythingStale(state);
      })
      .addCase(remoteDataChanged, (state, { payload }) => {
        markEverythingStale(state);
        Object.entries(state.details).forEach(([id, detail]) => {
          if (isAffected(payload, id)) detail.stale = true;
        });
      })
      .addCase(logoutUser.fulfilled, () => initialState)
      .addCase(sessionExpired, () => initialState);

    [createTrip, updateTrip, changeTripStatus, archiveTrip, restoreTrip].forEach((thunk) => {
      builder.addCase(thunk.fulfilled, (state, { payload }) => {
        upsert(state, payload);
        markEverythingStale(state);
      });
    });
  },
});

export const { invalidateTrips, tripAccessLost } = tripsSlice.actions;
export default tripsSlice.reducer;

// --- Selectors -----------------------------------------------------------------

export const selectTripById = (id) => (state) => state.trips.entities[id] ?? null;
const IDLE_DETAIL = Object.freeze({ status: 'idle', error: null });
export const selectTripDetail = (id) => (state) => state.trips.details[id] ?? IDLE_DETAIL;
export const selectTripList = (name) => (state) => state.trips.lists[name];
export const selectTripStats = (state) => state.trips.stats;

/** Memo-friendly: returns the same array while ids/entities are unchanged. */
const listCache = new WeakMap();
export const selectListTrips = (name) => (state) => {
  const { ids } = state.trips.lists[name];
  const { entities } = state.trips;
  const cached = listCache.get(ids);
  if (cached && cached.entities === entities) return cached.trips;
  const trips = ids.map((id) => entities[id]).filter(Boolean);
  listCache.set(ids, { entities, trips });
  return trips;
};
