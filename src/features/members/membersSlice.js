import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { memberService } from '../../services/memberService';
import { toSerializableError } from '../../utils/apiErrors';
import { logoutUser, sessionExpired } from '../auth/authSlice';
import { isAffected, remoteDataChanged } from '../realtime/realtimeActions';
import { fetchTrip, invalidateTrips, tripAccessLost } from '../trips/tripsSlice';
import { createExpense, deleteExpense, updateExpense } from '../expenses/expensesSlice';

/*
 * Per-trip membership cache: members, former members, email invitations,
 * shareable links and the activity feed. Every list is server data; mutations
 * mark the affected lists `stale` so the open views refetch. Losing access to
 * a trip (left, removed, 404) drops its cache so nothing stale stays visible.
 *
 * `revealedLinks` keeps the URL of links generated in THIS session, in memory
 * only: the server stores just a hash, so a link's URL can't be fetched later.
 */

export const LIST_KINDS = ['members', 'former', 'invitations', 'links', 'activity'];

const emptyList = Object.freeze({ items: [], total: 0, page: 1, pages: 0, counts: null, status: 'idle', error: null, stale: false, requestId: null });
const emptyTrip = () => Object.fromEntries(LIST_KINDS.map((k) => [k, { ...emptyList }]));

const initialState = {
  byTrip: {},
  revealedLinks: {},
  mine: { items: [], status: 'idle', error: null, stale: false },
};

const withErrors = (fn) => async (arg, thunkApi) => {
  try {
    return await fn(arg, thunkApi);
  } catch (error) {
    return thunkApi.rejectWithValue(toSerializableError(error));
  }
};

const FETCHERS = {
  members: (tripId, page) => memberService.list(tripId, { page, pageSize: 100 }),
  former: (tripId, page) => memberService.list(tripId, { page, pageSize: 50, status: 'former' }),
  invitations: (tripId, page) => memberService.listInvitations(tripId, { page, pageSize: 50 }),
  links: (tripId, page) => memberService.listLinks(tripId, { page, pageSize: 50 }),
  activity: (tripId, page) => memberService.activity(tripId, { page, pageSize: 30 }),
};

/** Load one list. Skips duplicate in-flight or already-fresh requests. */
export const fetchMemberList = createAsyncThunk(
  'members/fetchList',
  withErrors(({ tripId, kind, page = 1 }) => FETCHERS[kind](tripId, page)),
  {
    condition: ({ tripId, kind, page = 1, force = false }, { getState }) => {
      const list = getState().members.byTrip[tripId]?.[kind];
      if (!list) return true;
      if (list.status === 'loading') return false;
      return force || list.stale || list.status !== 'succeeded' || list.page !== page;
    },
  },
);

export const inviteMembers = createAsyncThunk(
  'members/invite',
  withErrors(({ tripId, emails, role }) => memberService.invite(tripId, emails, role)),
);
export const resendInvitation = createAsyncThunk(
  'members/resend',
  withErrors(({ tripId, id }) => memberService.resendInvitation(tripId, id)),
);
export const revokeInvitation = createAsyncThunk(
  'members/revokeInvitation',
  withErrors(({ tripId, id }) => memberService.revokeInvitation(tripId, id)),
);
export const createInvitationLink = createAsyncThunk(
  'members/createLink',
  withErrors(({ tripId, body }) => memberService.createLink(tripId, body)),
);
export const regenerateInvitationLink = createAsyncThunk(
  'members/regenerateLink',
  withErrors(({ tripId, id }) => memberService.regenerateLink(tripId, id)),
);
export const revokeInvitationLink = createAsyncThunk(
  'members/revokeLink',
  withErrors(({ tripId, id }) => memberService.revokeLink(tripId, id)),
);
export const changeMemberRole = createAsyncThunk(
  'members/changeRole',
  withErrors(async ({ tripId, memberId, role }, { dispatch }) => {
    const member = await memberService.changeRole(tripId, memberId, role);
    // My own role (and permissions) may have changed: refresh the trip.
    if (member.is_me) dispatch(fetchTrip(tripId));
    return member;
  }),
);
export const removeMember = createAsyncThunk(
  'members/remove',
  withErrors(async ({ tripId, memberId }, { dispatch }) => {
    await memberService.remove(tripId, memberId);
    dispatch(fetchTrip(tripId)); // member_count changed
    return memberId;
  }),
);
export const leaveTrip = createAsyncThunk(
  'members/leave',
  withErrors(async ({ tripId }, { dispatch }) => {
    const data = await memberService.leave(tripId);
    dispatch(tripAccessLost(tripId));
    return data;
  }),
);

export const fetchMyInvitations = createAsyncThunk('members/fetchMine', withErrors(() => memberService.mine()), {
  condition: ({ force = false } = {}, { getState }) => {
    const { status, stale } = getState().members.mine;
    if (status === 'loading') return false;
    return force || stale || status !== 'succeeded';
  },
});

const joined = (request) =>
  withErrors(async (arg, { dispatch }) => {
    const data = await request(arg);
    dispatch(invalidateTrips()); // the new trip must appear in every list
    return data;
  });

export const acceptInvitation = createAsyncThunk('members/accept', joined(({ token }) => memberService.accept(token)));
export const declineInvitation = createAsyncThunk('members/decline', withErrors(({ token }) => memberService.decline(token)));
export const acceptMyInvitation = createAsyncThunk('members/acceptMine', joined(({ id }) => memberService.acceptMine(id)));
export const declineMyInvitation = createAsyncThunk('members/declineMine', withErrors(({ id }) => memberService.declineMine(id)));

// --- Reducer ---------------------------------------------------------------------------

function tripState(state, tripId) {
  if (!state.byTrip[tripId]) state.byTrip[tripId] = emptyTrip();
  return state.byTrip[tripId];
}

function markStale(state, tripId, kinds) {
  const trip = state.byTrip[tripId];
  if (!trip) return;
  kinds.forEach((kind) => {
    trip[kind].stale = true;
  });
}

const STALE_AFTER = [
  [inviteMembers, ['invitations', 'activity']],
  [resendInvitation, ['invitations', 'activity']],
  [revokeInvitation, ['invitations', 'activity']],
  [createInvitationLink, ['links', 'activity']],
  [regenerateInvitationLink, ['links', 'activity']],
  [revokeInvitationLink, ['links', 'activity']],
  [changeMemberRole, ['members', 'activity']],
  [removeMember, ['members', 'former', 'activity']],
  // Expense events (Phase 4) also appear in the trip's history.
  [createExpense, ['activity']],
  [updateExpense, ['activity']],
  [deleteExpense, ['activity']],
];

const membersSlice = createSlice({
  name: 'members',
  initialState,
  reducers: {
    forgetRevealedLink: (state, { payload: id }) => {
      delete state.revealedLinks[id];
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMemberList.pending, (state, { meta }) => {
        const list = tripState(state, meta.arg.tripId)[meta.arg.kind];
        list.status = 'loading';
        list.stale = false;
        list.error = null;
        list.requestId = meta.requestId;
      })
      .addCase(fetchMemberList.fulfilled, (state, { payload, meta }) => {
        const list = state.byTrip[meta.arg.tripId]?.[meta.arg.kind];
        if (!list || list.requestId !== meta.requestId) return;
        Object.assign(list, {
          items: payload.items,
          total: payload.total,
          page: payload.page,
          pages: payload.pages,
          counts: payload.counts ?? null,
          status: 'succeeded',
          error: null,
          requestId: null,
        });
      })
      .addCase(fetchMemberList.rejected, (state, { payload, error, meta }) => {
        const list = state.byTrip[meta.arg.tripId]?.[meta.arg.kind];
        if (!list || list.requestId !== meta.requestId) return;
        list.status = 'failed';
        list.error = payload ?? { message: error.message };
        list.requestId = null;
        // Lost access (removed, trip deleted): forget everything about the trip.
        if (payload?.status === 404) delete state.byTrip[meta.arg.tripId];
      })
      .addCase(createInvitationLink.fulfilled, (state, { payload }) => {
        state.revealedLinks[payload.invitation.id] = payload.url;
      })
      .addCase(regenerateInvitationLink.fulfilled, (state, { payload }) => {
        state.revealedLinks[payload.invitation.id] = payload.url;
      })
      .addCase(revokeInvitationLink.fulfilled, (state, { payload }) => {
        delete state.revealedLinks[payload.id];
      })
      .addCase(fetchMyInvitations.pending, (state) => {
        state.mine.status = 'loading';
        state.mine.stale = false;
        state.mine.error = null;
      })
      .addCase(fetchMyInvitations.fulfilled, (state, { payload }) => {
        state.mine = { ...state.mine, items: payload, status: 'succeeded', error: null };
      })
      .addCase(fetchMyInvitations.rejected, (state, { payload, error }) => {
        state.mine.status = 'failed';
        state.mine.error = payload ?? { message: error.message };
      })
      .addCase(tripAccessLost, (state, { payload: tripId }) => {
        delete state.byTrip[tripId];
      })
      .addCase(fetchTrip.rejected, (state, { meta, payload }) => {
        if (payload?.status === 404) delete state.byTrip[meta.arg];
      })
      .addCase(remoteDataChanged, (state, { payload }) => {
        state.mine.stale = true;
        Object.keys(state.byTrip).forEach((id) => isAffected(payload, id) && markStale(state, id, LIST_KINDS));
      })
      .addCase(logoutUser.fulfilled, () => initialState)
      .addCase(sessionExpired, () => initialState);

    [acceptMyInvitation, declineMyInvitation].forEach((thunk) => {
      builder.addCase(thunk.fulfilled, (state, { meta }) => {
        state.mine.items = state.mine.items.filter((inv) => inv.id !== meta.arg.id);
        state.mine.stale = true;
      });
    });
    builder.addCase(acceptInvitation.fulfilled, (state) => {
      state.mine.stale = true;
    });
    // Matchers run after (and in addition to) the cases above.
    STALE_AFTER.forEach(([thunk, kinds]) => {
      builder.addMatcher(thunk.fulfilled.match, (state, { meta }) => markStale(state, meta.arg.tripId, kinds));
    });
  },
});

export const { forgetRevealedLink } = membersSlice.actions;
export default membersSlice.reducer;

// --- Selectors ----------------------------------------------------------------------------

const IDLE = Object.freeze({ ...emptyList });
export const selectMemberList = (tripId, kind) => (state) => state.members.byTrip[tripId]?.[kind] ?? IDLE;
export const selectRevealedLinks = (state) => state.members.revealedLinks;
export const selectMyInvitations = (state) => state.members.mine;
