import { createSlice, nanoid } from '@reduxjs/toolkit';

const MAX_TOASTS = 4;

const notificationSlice = createSlice({
  name: 'notifications',
  initialState: { toasts: [] },
  reducers: {
    addToast: {
      reducer: (state, { payload }) => {
        state.toasts.push(payload);
        if (state.toasts.length > MAX_TOASTS) state.toasts.shift();
      },
      prepare: ({ type = 'info', title, message, duration = 4500 }) => ({
        payload: { id: nanoid(), type, title, message, duration },
      }),
    },
    dismissToast: (state, { payload: id }) => {
      state.toasts = state.toasts.filter((toast) => toast.id !== id);
    },
  },
});

export const { addToast, dismissToast } = notificationSlice.actions;
export default notificationSlice.reducer;

export const toast = {
  success: (message, title) => addToast({ type: 'success', message, title }),
  error: (message, title) => addToast({ type: 'error', message, title, duration: 6000 }),
  info: (message, title) => addToast({ type: 'info', message, title }),
};

export const selectToasts = (state) => state.notifications.toasts;
