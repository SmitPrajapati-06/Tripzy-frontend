import { createAsyncThunk, createSlice, isAnyOf } from '@reduxjs/toolkit';
import { notificationService } from '../../services/notificationService';
import { toSerializableError } from '../../utils/apiErrors';
import { logoutUser, sessionExpired } from '../auth/authSlice';

/*
 * The user's notifications. (Toasts live in notificationSlice.)
 *   unread  the server's unread count, shown on the bell
 *   panel   the newest ones, for the bell's panel
 *   page    one filtered page, for /notifications
 * Reading and dismissing update the screen at once and are rolled back if the
 * server refuses. `stale` makes whatever is open refetch.
 */

export const PANEL_SIZE = 8;
export const PAGE_SIZE = 20;

const emptyList = () => ({ items: [], total: 0, page: 1, pages: 0, status: 'idle', error: null, stale: false, requestId: null });
const initialState = {
  unread: null,
  countStale: false,
  countRequestId: null,
  panel: emptyList(),
  page: { ...emptyList(), key: null },
  undo: {}, // request id -> what to restore if it fails
};

const withErrors = (fn) => async (arg, { rejectWithValue }) => {
  try {
    return await fn(arg);
  } catch (error) {
    return rejectWithValue(toSerializableError(error));
  }
};

export const fetchUnreadCount = createAsyncThunk('inbox/unread', withErrors(() => notificationService.unreadCount()));
export const fetchPanel = createAsyncThunk('inbox/panel', withErrors(() => notificationService.list({ page: 1, pageSize: PANEL_SIZE })));
export const fetchInboxPage = createAsyncThunk(
  'inbox/page',
  withErrors((query) => notificationService.list({ ...query, pageSize: PAGE_SIZE })),
);
export const markRead = createAsyncThunk('inbox/markRead', withErrors((id) => notificationService.markRead(id)));
export const markAllRead = createAsyncThunk('inbox/markAllRead', withErrors((category) => notificationService.markAllRead(category)));
export const dismissNotification = createAsyncThunk('inbox/dismiss', withErrors((id) => notificationService.dismiss(id)));

const LISTS = ['panel', 'page'];

const markStale = (state) => {
  state.countStale = true;
  LISTS.forEach((name) => {
    state[name].stale = true;
  });
};

function remember(state, requestId) {
  state.undo[requestId] = { unread: state.unread, panel: state.panel.items, page: state.page.items, pageTotal: state.page.total };
}

/** Put back what the screen showed before, and refetch: the server knows best. */
function rollBack(state, requestId) {
  const undo = state.undo[requestId];
  if (!undo) return;
  state.unread = undo.unread;
  state.panel.items = undo.panel;
  state.page.items = undo.page;
  state.page.total = undo.pageTotal;
  delete state.undo[requestId];
  markStale(state);
}

const find = (state, id) => state.panel.items.find((n) => n.id === id) ?? state.page.items.find((n) => n.id === id);
const countDown = (state) => {
  if (state.unread) state.unread -= 1;
};

const inboxSlice = createSlice({
  name: 'inbox',
  initialState,
  reducers: {
    /** Something about the notifications changed on the server. */
    inboxChanged: markStale,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchUnreadCount.pending, (state, { meta }) => {
        state.countStale = false;
        state.countRequestId = meta.requestId;
      })
      .addCase(fetchUnreadCount.fulfilled, (state, { payload, meta }) => {
        if (state.countRequestId === meta.requestId) state.unread = payload.unread_count;
      });

    Object.entries({ panel: fetchPanel, page: fetchInboxPage }).forEach(([name, thunk]) => {
      builder
        .addCase(thunk.pending, (state, { meta }) => {
          const list = state[name];
          if (name === 'page') {
            const key = JSON.stringify(meta.arg ?? {});
            if (list.key !== key) Object.assign(list, emptyList(), { key }); // other filters: no old rows
          }
          Object.assign(list, { status: 'loading', error: null, stale: false, requestId: meta.requestId });
        })
        .addCase(thunk.fulfilled, (state, { payload, meta }) => {
          const list = state[name];
          if (list.requestId !== meta.requestId) return;
          Object.assign(list, { items: payload.items, total: payload.total, page: payload.page, pages: payload.pages, status: 'succeeded' });
          state.unread = payload.unread_count;
        })
        .addCase(thunk.rejected, (state, { payload, error, meta }) => {
          const list = state[name];
          if (list.requestId !== meta.requestId) return;
          Object.assign(list, { status: 'failed', error: payload ?? { message: error.message } });
        });
    });

    builder
      .addCase(markRead.pending, (state, { meta }) => {
        const id = meta.arg;
        const item = find(state, id);
        if (!item || item.is_read) return;
        remember(state, meta.requestId);
        countDown(state);
        LISTS.forEach((name) => {
          state[name].items = state[name].items.map((n) => (n.id === id ? { ...n, is_read: true } : n));
        });
      })
      .addCase(markAllRead.pending, (state, { meta }) => {
        remember(state, meta.requestId);
        const category = meta.arg;
        LISTS.forEach((name) => {
          state[name].items = state[name].items.map((n) => (!category || n.category === category ? { ...n, is_read: true } : n));
        });
        if (!category) state.unread = 0;
      })
      .addCase(dismissNotification.pending, (state, { meta }) => {
        const id = meta.arg;
        remember(state, meta.requestId);
        if (find(state, id)?.is_read === false) countDown(state);
        if (state.page.items.some((n) => n.id === id)) state.page.total -= 1;
        LISTS.forEach((name) => {
          state[name].items = state[name].items.filter((n) => n.id !== id);
        });
      })
      .addCase(markAllRead.fulfilled, (state, { payload, meta }) => {
        delete state.undo[meta.requestId];
        state.unread = payload.unread_count;
        state.page.stale = true; // an "unread" list is now empty
      })
      .addCase(dismissNotification.fulfilled, (state, { meta }) => {
        delete state.undo[meta.requestId];
        markStale(state); // fill the gap
      })
      .addCase(markRead.fulfilled, (state, { meta }) => {
        delete state.undo[meta.requestId];
      })
      .addMatcher(isAnyOf(markRead.rejected, markAllRead.rejected, dismissNotification.rejected), (state, { meta }) =>
        rollBack(state, meta.requestId),
      )
      .addMatcher(isAnyOf(logoutUser.fulfilled, sessionExpired), () => initialState);
  },
});

export const { inboxChanged } = inboxSlice.actions;
export default inboxSlice.reducer;

export const selectUnread = (state) => state.inbox.unread;
export const selectCountStale = (state) => state.inbox.countStale;
export const selectPanel = (state) => state.inbox.panel;
export const selectInboxPage = (state) => state.inbox.page;
