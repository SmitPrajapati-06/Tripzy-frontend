import { useEffect, useState } from 'react';
import { Provider, useDispatch, useSelector } from 'react-redux';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { makeStore } from './app/store';
import { bootstrapSession, selectAuthStatus } from './features/auth/authSlice';
import { routes } from './routes/routes';
import { CelebrationLayer } from './components/celebrations/CelebrationLayer';
import { splashReady } from './services/splash';
import { Toaster } from './components/ui/Toaster';

function SessionBootstrap({ children }) {
  const dispatch = useDispatch();
  useEffect(() => {
    dispatch(bootstrapSession());
  }, [dispatch]);
  const resolved = !['idle', 'checking'].includes(useSelector(selectAuthStatus));
  useEffect(() => {
    if (resolved) splashReady();
  }, [resolved]);
  return children;
}

// One store per page. StrictMode calls useState initialisers twice in development;
// a second makeStore() would re-point the API client (access token, refresh
// handling) at a store React then discards, so requests would go out unauthenticated.
let appStore = null;
const getAppStore = () => {
  appStore ??= makeStore();
  return appStore;
};

export default function App({ store: providedStore }) {
  const [store] = useState(() => providedStore ?? getAppStore());
  const [router] = useState(() => createBrowserRouter(routes));
  return (
    <Provider store={store}>
      <SessionBootstrap>
        <RouterProvider router={router} />
        <CelebrationLayer />
        <Toaster />
      </SessionBootstrap>
    </Provider>
  );
}
