import { createAsyncThunk, createSlice, isAnyOf } from '@reduxjs/toolkit';
import { activityService } from '../../services/activityService';
import { toSerializableError } from '../../utils/apiErrors';
import { logoutUser, sessionExpired } from '../auth/authSlice';
import { isAffected, remoteDataChanged } from '../realtime/realtimeActions';

/*
 * Activity history, one list per scope: a trip's id, or MINE. Only what the
 * server sent; entries never change, so a refresh adds the newer ones in front
 * of what's loaded and leaves the reader where they are.
 */

export const MINE = 'mine';
export const PAGE_SIZE = 30;

export const fetchActivity = createAsyncThunk(
  'activity/fetch',
  /** { scope, query, more }: more = the page after what's loaded. */
  async ({ scope, query, more = false }, { getState, rejectWithValue }) => {
    const params = { ...query, limit: PAGE_SIZE, cursor: more ? getState().activity[scope]?.cursor : undefined };
    try {
      return await (scope === MINE ? activityService.mine(params) : activityService.trip(scope, params));
    } catch (error) {
      return rejectWithValue(toSerializableError(error));
    }
  },
);

const emptyList = (key) => ({
  key, items: [], cursor: null, status: 'idle', error: null, loadingMore: false, moreError: null, stale: false, requestId: null, moreId: null,
});
const EMPTY = emptyList(null);
const keyOf = (query) => JSON.stringify(query ?? {});

const activitySlice = createSlice({
  name: 'activity',
  initialState: {},
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchActivity.pending, (state, { meta }) => {
        const { scope, query, more } = meta.arg;
        const key = keyOf(query);
        if (state[scope]?.key !== key) state[scope] = emptyList(key); // other filters: no old rows
        const list = state[scope];
        // A refresh and "show more" can be under way together.
        if (more) Object.assign(list, { moreId: meta.requestId, loadingMore: true, moreError: null });
        else Object.assign(list, { requestId: meta.requestId, status: 'loading', error: null, stale: false });
      })
      .addCase(fetchActivity.fulfilled, (state, { payload, meta }) => {
        const list = state[meta.arg.scope];
        if (list?.[meta.arg.more ? 'moreId' : 'requestId'] !== meta.requestId) return;
        const known = new Set(list.items.map((e) => e.id));
        if (meta.arg.more) {
          list.items.push(...payload.items.filter((e) => !known.has(e.id)));
          list.cursor = payload.next_cursor;
          list.loadingMore = false;
          return;
        }
        const connects = meta.arg.query?.sort !== 'oldest' && payload.items.some((e) => known.has(e.id));
        if (connects) {
          const fresh = new Set(payload.items.map((e) => e.id));
          list.items = [...payload.items, ...list.items.filter((e) => !fresh.has(e.id))];
        } else {
          Object.assign(list, { items: payload.items, moreId: null, loadingMore: false }); // a page after the old list no longer fits
          list.cursor = payload.next_cursor;
        }
        list.status = 'succeeded';
      })
      .addCase(fetchActivity.rejected, (state, { payload, error, meta }) => {
        const list = state[meta.arg.scope];
        if (list?.[meta.arg.more ? 'moreId' : 'requestId'] !== meta.requestId) return;
        const problem = payload ?? { message: error.message };
        if (meta.arg.more) Object.assign(list, { loadingMore: false, moreError: problem });
        else Object.assign(list, { status: 'failed', error: problem });
      })
      .addMatcher(remoteDataChanged.match, (state, { payload }) => {
        Object.entries(state).forEach(([scope, list]) => {
          if (scope === MINE || isAffected(payload, scope)) list.stale = true;
        });
      })
      .addMatcher(isAnyOf(logoutUser.fulfilled, sessionExpired), () => ({}));
  },
});

export default activitySlice.reducer;

/** The list, unless what's loaded was for other filters. */
export const selectActivity = (scope, query) => (state) => {
  const list = state.activity[scope];
  return list?.key === keyOf(query) ? list : EMPTY;
};
