import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { userService } from '../../services/userService';
import { toSerializableError } from '../../utils/apiErrors';
import {
  bootstrapSession,
  loginUser,
  logoutUser,
  sessionExpired,
  sessionRefreshed,
} from '../auth/authSlice';

const initialState = {
  current: null,
  loading: false,
};

const withErrors = (fn) => async (arg, thunkApi) => {
  try {
    return await fn(arg, thunkApi);
  } catch (error) {
    return thunkApi.rejectWithValue(toSerializableError(error));
  }
};

export const fetchCurrentUser = createAsyncThunk('user/fetchMe', withErrors(() => userService.getMe()));

export const updateProfile = createAsyncThunk('user/update', withErrors((changes) => userService.updateMe(changes)));

export const changePassword = createAsyncThunk(
  'user/changePassword',
  withErrors(async (payload, { dispatch }) => {
    const data = await userService.changePassword(payload);
    // The backend issues a fresh session for this device.
    dispatch(sessionRefreshed(data));
    return data;
  }),
);

export const requestEmailChange = createAsyncThunk(
  'user/requestEmailChange',
  withErrors((payload) => userService.requestEmailChange(payload)),
);

const setUserFromSession = (state, { payload }) => {
  if (payload?.user) state.current = payload.user;
};

const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loginUser.fulfilled, setUserFromSession)
      .addCase(bootstrapSession.fulfilled, setUserFromSession)
      .addCase(sessionRefreshed, setUserFromSession)
      .addCase(fetchCurrentUser.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchCurrentUser.fulfilled, (state, { payload }) => {
        state.loading = false;
        state.current = payload;
      })
      .addCase(fetchCurrentUser.rejected, (state) => {
        state.loading = false;
      })
      .addCase(updateProfile.fulfilled, (state, { payload }) => {
        state.current = payload;
      })
      .addCase(logoutUser.fulfilled, () => initialState)
      .addCase(sessionExpired, () => initialState);
  },
});

export default userSlice.reducer;

export const selectCurrentUser = (state) => state.user.current;
