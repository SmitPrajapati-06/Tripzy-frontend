import { Navigate, Outlet, useLocation } from 'react-router';
import { useSelector } from 'react-redux';
import { ServerUnreachable } from '../components/ServerUnreachable';
import { AppShellSkeleton } from '../components/skeletons';
import { FullPageLoader } from '../components/ui/Spinner';
import { selectAuthStatus } from '../features/auth/authSlice';

const isResolving = (status) => status === 'idle' || status === 'checking';

/** Only for signed-in (and therefore verified) users. */
export function ProtectedRoute() {
  const status = useSelector(selectAuthStatus);
  const location = useLocation();
  if (isResolving(status)) return <AppShellSkeleton pathname={location.pathname} label="Restoring your session…" />;
  if (status === 'unreachable') return <ServerUnreachable />;
  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}

/** Login / register / forgot password: signed-in users go to the dashboard. */
export function PublicOnlyRoute() {
  const status = useSelector(selectAuthStatus);
  const location = useLocation();
  if (isResolving(status)) return <FullPageLoader />;
  if (status === 'unreachable') return <ServerUnreachable />;
  if (status === 'authenticated') {
    const from = location.state?.from;
    const safeFrom = typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/dashboard';
    return <Navigate to={safeFrom} replace />;
  }
  return <Outlet />;
}
