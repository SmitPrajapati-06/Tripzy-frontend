import { createAsyncThunk, createSlice, isAnyOf } from '@reduxjs/toolkit';
import { reportService } from '../../services/reportService';
import { toSerializableError } from '../../utils/apiErrors';
import { logoutUser, sessionExpired } from '../auth/authSlice';
import { isAffected, remoteDataChanged } from '../realtime/realtimeActions';
import { fetchTrip, tripAccessLost } from '../trips/tripsSlice';

/*
 * Reports as the server sent them; nothing is calculated here. Per trip, three
 * parts: `overview`, `top` (largest expenses) and `member` (one person's report).
 * While other filters load, a part keeps what it has (`data`, for `dataKey`) so
 * the page doesn't jump; if that load fails, the old data goes, so numbers for
 * other filters are never left standing.
 */

export const reportKey = (query) => JSON.stringify(query ?? {});

const emptyPart = () => ({ key: null, data: null, dataKey: null, status: 'idle', error: null, stale: false, requestId: null });
const EMPTY = Object.freeze(emptyPart());

export const fetchReport = createAsyncThunk('reports/fetch', async ({ tripId, part, query }, { dispatch, rejectWithValue }) => {
  try {
    return await reportService[part](tripId, query);
  } catch (error) {
    const problem = toSerializableError(error);
    // No longer a member (or the trip is gone): let the trip page find out and say so.
    if (problem.status === 404 && problem.code !== 'member_not_found') dispatch(fetchTrip(tripId));
    return rejectWithValue(problem);
  }
});

const partOf = (state, { tripId, part }) => {
  state[tripId] ??= { overview: emptyPart(), top: emptyPart(), member: emptyPart() };
  return state[tripId][part];
};

const reportsSlice = createSlice({
  name: 'reports',
  initialState: {},
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchReport.pending, (state, { meta }) => {
        Object.assign(partOf(state, meta.arg), {
          key: reportKey(meta.arg.query), requestId: meta.requestId, status: 'loading', error: null, stale: false,
        });
      })
      .addCase(fetchReport.fulfilled, (state, { payload, meta }) => {
        const part = state[meta.arg.tripId]?.[meta.arg.part];
        if (part?.requestId !== meta.requestId) return; // superseded, or the trip is gone
        Object.assign(part, { data: payload, dataKey: part.key, status: 'succeeded' });
      })
      .addCase(fetchReport.rejected, (state, { payload, error, meta }) => {
        const part = state[meta.arg.tripId]?.[meta.arg.part];
        if (part?.requestId !== meta.requestId) return;
        Object.assign(part, { status: 'failed', error: payload ?? { message: error.message } });
        if (part.dataKey !== part.key || [403, 404].includes(payload?.status)) part.data = null;
      })
      .addMatcher(remoteDataChanged.match, (state, { payload }) => {
        Object.entries(state).forEach(([tripId, parts]) => {
          if (isAffected(payload, tripId)) Object.values(parts).forEach((part) => (part.stale = true));
        });
      })
      .addMatcher(tripAccessLost.match, (state, { payload: tripId }) => {
        delete state[tripId];
      })
      .addMatcher(fetchTrip.rejected.match, (state, { meta, payload }) => {
        if (payload?.status === 404) delete state[meta.arg];
      })
      .addMatcher(isAnyOf(logoutUser.fulfilled, sessionExpired), () => ({}));
  },
});

export default reportsSlice.reducer;

export const selectReport = (tripId, part) => (state) => state.reports[tripId]?.[part] ?? EMPTY;
