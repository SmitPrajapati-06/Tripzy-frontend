import { combineReducers, configureStore, createListenerMiddleware, isAnyOf } from '@reduxjs/toolkit';
import authReducer, {
  bootstrapSession,
  isRefused,
  loginUser,
  logoutUser,
  sessionExpired,
  sessionRefreshed,
} from '../features/auth/authSlice';
import userReducer from '../features/user/userSlice';
import notificationReducer from '../features/notifications/notificationSlice';
import tripsReducer from '../features/trips/tripsSlice';
import membersReducer from '../features/members/membersSlice';
import expensesReducer from '../features/expenses/expensesSlice';
import settlementsReducer from '../features/settlements/settlementsSlice';
import activityReducer from '../features/activity/activitySlice';
import reportsReducer from '../features/reports/reportsSlice';
import dashboardReducer from '../features/dashboard/dashboardSlice';
import inboxReducer from '../features/notifications/inboxSlice';
import celebrationReducer from '../features/celebrations/celebrationSlice';
import { listenForCelebrations } from '../features/celebrations/celebrationListener';
import preferencesReducer from '../features/notifications/preferencesSlice';
import { configureApiClient } from '../services/apiClient';
import { sessionHint } from '../services/sessionHint';

export const rootReducer = combineReducers({
  auth: authReducer,
  user: userReducer,
  notifications: notificationReducer, // toasts
  inbox: inboxReducer,
  preferences: preferencesReducer,
  trips: tripsReducer,
  members: membersReducer,
  expenses: expensesReducer,
  settlements: settlementsReducer,
  dashboard: dashboardReducer,
  activity: activityReducer,
  reports: reportsReducer,
  celebrations: celebrationReducer,
});

function createSessionListener() {
  const listener = createListenerMiddleware();
  listener.startListening({
    matcher: isAnyOf(loginUser.fulfilled, sessionRefreshed),
    effect: () => sessionHint.set(),
  });
  listener.startListening({
    predicate: (action) =>
      isAnyOf(logoutUser.fulfilled, sessionExpired)(action) || (bootstrapSession.rejected.match(action) && isRefused(action)),
    effect: () => sessionHint.clear(),
  });
  return listener;
}

export function makeStore(preloadedState) {
  const listener = createSessionListener();
  listenForCelebrations(listener);
  const store = configureStore({
    reducer: rootReducer,
    preloadedState,
    middleware: (getDefault) => getDefault().prepend(listener.middleware),
  });
  configureApiClient({
    getAccessToken: () => store.getState().auth.accessToken,
    onRefreshed: (data) => store.dispatch(sessionRefreshed(data)),
    onSessionExpired: () => {
      if (store.getState().auth.status === 'authenticated') store.dispatch(sessionExpired());
    },
  });
  return store;
}
