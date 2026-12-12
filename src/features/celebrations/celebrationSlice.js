import { createSlice, nanoid } from '@reduxjs/toolkit';
import { logoutUser, sessionExpired } from '../auth/authSlice';

/*
 * The celebration on screen, if any. Pages never start one: celebrationListener.js does,
 * when the server has confirmed that the thing being celebrated really happened.
 *
 * size: 'sparkle' a few stars | 'small' a handful of confetti | 'big' party poppers
 */
const initialState = { current: null };

const celebrationSlice = createSlice({
  name: 'celebrations',
  initialState,
  reducers: {
    celebrate: {
      reducer: (state, { payload }) => {
        state.current = payload;
      },
      prepare: ({ size, message = null }) => ({ payload: { id: nanoid(), size, message } }),
    },
    celebrationOver: (state, { payload: id }) => {
      if (state.current?.id === id) state.current = null;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(logoutUser.fulfilled, () => initialState).addCase(sessionExpired, () => initialState);
  },
});

export const { celebrate, celebrationOver } = celebrationSlice.actions;
export const selectCelebration = (state) => state.celebrations.current;
export default celebrationSlice.reducer;
