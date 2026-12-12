import { createAsyncThunk, createSlice, isAnyOf } from '@reduxjs/toolkit';
import { notificationService } from '../../services/notificationService';
import { toSerializableError } from '../../utils/apiErrors';
import { logoutUser, sessionExpired } from '../auth/authSlice';

const initialState = { data: null, status: 'idle', error: null, saving: {} }; // saving: switch -> value to restore on failure

const withErrors = (fn) => async (arg, { rejectWithValue }) => {
  try {
    return await fn(arg);
  } catch (error) {
    return rejectWithValue(toSerializableError(error));
  }
};

export const fetchPreferences = createAsyncThunk('preferences/fetch', withErrors(() => notificationService.preferences()));
export const updatePreference = createAsyncThunk(
  'preferences/update',
  withErrors(({ name, value }) => notificationService.updatePreferences({ [name]: value })),
  { condition: ({ name }, { getState }) => !(name in getState().preferences.saving) },
);

const preferencesSlice = createSlice({
  name: 'preferences',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchPreferences.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(fetchPreferences.fulfilled, (state, { payload }) => {
        state.data = payload;
        state.status = 'succeeded';
      })
      .addCase(fetchPreferences.rejected, (state, { payload, error }) => {
        state.status = 'failed';
        state.error = payload ?? { message: error.message };
      })
      .addCase(updatePreference.pending, (state, { meta }) => {
        const { name, value } = meta.arg;
        state.saving[name] = state.data[name];
        state.data[name] = value;
      })
      .addCase(updatePreference.fulfilled, (state, { payload, meta }) => {
        delete state.saving[meta.arg.name];
        Object.entries(payload).forEach(([name, value]) => {
          if (!(name in state.saving)) state.data[name] = value; // not one still being saved
        });
      })
      .addCase(updatePreference.rejected, (state, { meta }) => {
        const { name } = meta.arg;
        if (name in state.saving) state.data[name] = state.saving[name];
        delete state.saving[name];
      })
      .addMatcher(isAnyOf(logoutUser.fulfilled, sessionExpired), () => initialState);
  },
});

export default preferencesSlice.reducer;
export const selectPreferences = (state) => state.preferences;
