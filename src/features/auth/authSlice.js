import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { authService } from '../../services/authService';
import { sessionHint } from '../../services/sessionHint';
import { toSerializableError } from '../../utils/apiErrors';

/**
 * status:
 *  - 'idle'            app has not checked for an existing session yet
 *  - 'checking'        restoring a session via the refresh cookie
 *  - 'authenticated'   access token in memory
 *  - 'unauthenticated' no session
 *  - 'unreachable'     couldn't ask the server whether there is a session (offline, server down)
 */
const initialState = {
  accessToken: null,
  expiresIn: null,
  status: 'idle',
};

export const bootstrapSession = createAsyncThunk(
  'auth/bootstrap',
  async (_, { rejectWithValue }) => {
    if (!sessionHint.has()) return null;
    try {
      return await authService.refresh();
    } catch (error) {
      return rejectWithValue(toSerializableError(error));
    }
  },
  // Runs once, even under React StrictMode's double effects. Again only after a failed attempt.
  { condition: (_, { getState }) => ['idle', 'unreachable'].includes(getState().auth.status) },
);

export const loginUser = createAsyncThunk('auth/login', async (credentials, { rejectWithValue }) => {
  try {
    return await authService.login(credentials);
  } catch (error) {
    return rejectWithValue(toSerializableError(error));
  }
});

export const logoutUser = createAsyncThunk('auth/logout', async () => {
  try {
    await authService.logout();
  } catch {
    // Even if the network call fails, local state is cleared and the cookie
    // will expire; the server session is revoked on the next successful call.
  }
});

/** The server said there's no session (as opposed to not answering). */
export const isRefused = ({ payload }) => [401, 403].includes(payload?.status);

const setSession = (state, { payload }) => {
  state.accessToken = payload.access_token;
  state.expiresIn = payload.expires_in;
  state.status = 'authenticated';
};

const clearSession = (state) => {
  state.accessToken = null;
  state.expiresIn = null;
  state.status = 'unauthenticated';
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    sessionRefreshed: setSession,
    sessionExpired: clearSession,
  },
  extraReducers: (builder) => {
    builder
      .addCase(bootstrapSession.pending, (state) => {
        state.status = 'checking';
      })
      .addCase(bootstrapSession.fulfilled, (state, action) => {
        if (action.payload) setSession(state, action);
        else clearSession(state);
      })
      .addCase(bootstrapSession.rejected, (state, action) => {
        clearSession(state);
        if (!isRefused(action)) state.status = 'unreachable';
      })
      .addCase(loginUser.fulfilled, setSession)
      .addCase(logoutUser.fulfilled, clearSession);
  },
});

export const { sessionRefreshed, sessionExpired } = authSlice.actions;
export default authSlice.reducer;

export const selectAuthStatus = (state) => state.auth.status;
export const selectIsAuthenticated = (state) => state.auth.status === 'authenticated';
export const selectAccessToken = (state) => state.auth.accessToken;
