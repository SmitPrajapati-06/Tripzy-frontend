import { createAsyncThunk, createSlice, isAnyOf } from '@reduxjs/toolkit';
import { dashboardService } from '../../services/dashboardService';
import { toSerializableError } from '../../utils/apiErrors';
import { logoutUser, sessionExpired } from '../auth/authSlice';
import { acceptMyInvitation, declineMyInvitation } from '../members/membersSlice';
import { cancelSettlement, confirmSettlement, rejectSettlement } from '../settlements/settlementsSlice';
import { remoteDataChanged } from '../realtime/realtimeActions';

/*
 * Four independent sections, so a slow or failing one never blanks the others.
 * A failed refresh keeps the last data next to the error. Responses of
 * superseded requests are ignored. Nothing is calculated here.
 */

export const ACTIVITY_LIMIT = 6;
export const TRIPS_PAGE_SIZE = 6;

const section = () => ({ data: null, status: 'idle', error: null, stale: false, requestId: null });
const initialState = { summary: section(), trips: { ...section(), query: null }, activity: section(), actions: section() };

const makeThunk = (name, request) =>
  createAsyncThunk(
    `dashboard/${name}`,
    async (arg, { rejectWithValue }) => {
      try {
        return await request(arg);
      } catch (error) {
        return rejectWithValue(toSerializableError(error));
      }
    },
  );

export const fetchSummary = makeThunk('summary', () => dashboardService.summary());
export const fetchDashboardTrips = makeThunk('trips', (query) => dashboardService.trips({ ...query, pageSize: TRIPS_PAGE_SIZE }));
export const fetchActivity = makeThunk('activity', () => dashboardService.activity(ACTIVITY_LIMIT));
export const fetchPendingActions = makeThunk('actions', () => dashboardService.pendingActions());

const markStale = (state) => {
  Object.values(state).forEach((entry) => {
    entry.stale = true;
  });
};

const dashboardSlice = createSlice({
  name: 'dashboard',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    Object.entries({ summary: fetchSummary, trips: fetchDashboardTrips, activity: fetchActivity, actions: fetchPendingActions }).forEach(
      ([name, thunk]) => {
        builder
          .addCase(thunk.pending, (state, { meta }) => {
            // Anything that changes from here on makes this section stale again.
            Object.assign(state[name], { status: 'loading', stale: false, requestId: meta.requestId });
            if (name === 'trips') state.trips.query = meta.arg ?? null;
          })
          .addCase(thunk.fulfilled, (state, { payload, meta }) => {
            if (state[name].requestId !== meta.requestId) return;
            Object.assign(state[name], { data: payload, status: 'succeeded', error: null });
          })
          .addCase(thunk.rejected, (state, { payload, error, meta }) => {
            if (state[name].requestId !== meta.requestId) return;
            Object.assign(state[name], { status: 'failed', error: payload ?? { message: error.message } });
          });
      },
    );
    const acted = [confirmSettlement, rejectSettlement, cancelSettlement, acceptMyInvitation, declineMyInvitation];
    builder
      .addMatcher(isAnyOf(...acted.flatMap((t) => [t.fulfilled, t.rejected])), markStale)
      .addMatcher(remoteDataChanged.match, markStale)
      .addMatcher(isAnyOf(logoutUser.fulfilled, sessionExpired), () => initialState);
  },
});

export default dashboardSlice.reducer;

export const selectDashboard = (name) => (state) => state.dashboard[name];
