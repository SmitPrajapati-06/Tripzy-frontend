import { lazy, Suspense } from 'react';
import { Navigate, useLocation } from 'react-router';
import { AppShellSkeleton } from '../components/skeletons';
import { FullPageLoader } from '../components/ui/Spinner';
import { AuthLayout } from '../layouts/AuthLayout';
import { ProtectedRoute, PublicOnlyRoute } from './guards';
import LoginPage from '../pages/auth/LoginPage';
import RegisterPage from '../pages/auth/RegisterPage';
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage';
import ResetPasswordPage from '../pages/auth/ResetPasswordPage';
import CheckEmailPage from '../pages/auth/CheckEmailPage';
import VerifyEmailPage from '../pages/auth/VerifyEmailPage';
import NotFoundPage from '../pages/NotFoundPage';
import { RouteError } from '../pages/RouteError';

// The signed-in area is code-split so the auth screens load fast.
const AppLayout = lazy(() => import('../layouts/AppLayout').then((m) => ({ default: m.AppLayout })));
const DashboardPage = lazy(() => import('../pages/DashboardPage'));
const ProfilePage = lazy(() => import('../pages/profile/ProfilePage'));
const EditProfilePage = lazy(() => import('../pages/profile/EditProfilePage'));
const AvatarSelectionPage = lazy(() => import('../pages/profile/AvatarSelectionPage'));
const ChangePasswordPage = lazy(() => import('../pages/profile/ChangePasswordPage'));
const MyActivityPage = lazy(() => import('../pages/profile/MyActivityPage'));
const NotificationsPage = lazy(() => import('../pages/NotificationsPage'));
const NotificationSettingsPage = lazy(() => import('../pages/profile/NotificationSettingsPage'));
const TripsPage = lazy(() => import('../pages/trips/TripsPage'));
const ArchivedTripsPage = lazy(() => import('../pages/trips/ArchivedTripsPage'));
const CreateTripPage = lazy(() => import('../pages/trips/CreateTripPage'));
const TripLayout = lazy(() => import('../pages/trips/TripLayout'));
const TripOverviewPage = lazy(() => import('../pages/trips/TripOverviewPage'));
const EditTripPage = lazy(() => import('../pages/trips/EditTripPage'));
const TripSettingsPage = lazy(() => import('../pages/trips/TripSettingsPage'));
const TripMembersPage = lazy(() => import('../pages/trips/TripMembersPage'));
const TripExpensesPage = lazy(() => import('../pages/trips/TripExpensesPage'));
const ExpenseDetailsPage = lazy(() => import('../pages/trips/ExpenseDetailsPage'));
const TripSettlementsPage = lazy(() => import('../pages/trips/TripSettlementsPage'));
const TripActivityPage = lazy(() => import('../pages/trips/TripActivityPage'));
const TripReportsPage = lazy(() => import('../pages/trips/TripReportsPage'));
const ExpenseEditorPage = lazy(() => import('../pages/trips/ExpenseEditorPage'));
const InvitationPage = lazy(() => import('../pages/InvitationPage'));

function ShellFallback() {
  return <AppShellSkeleton pathname={useLocation().pathname} label="Loading Tripzy…" />;
}

const withSuspense = (element) => <Suspense fallback={<FullPageLoader />}>{element}</Suspense>;

const pages = [
  { path: '/', element: <Navigate to="/dashboard" replace /> },
  {
    element: <AuthLayout />,
    children: [
      {
        element: <PublicOnlyRoute />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/register', element: <RegisterPage /> },
          { path: '/forgot-password', element: <ForgotPasswordPage /> },
        ],
      },
      // Reachable whether or not the visitor is signed in (links arrive by email).
      { path: '/check-email', element: <CheckEmailPage /> },
      { path: '/verify-email', element: <VerifyEmailPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: (
          <Suspense fallback={<ShellFallback />}>
            <AppLayout />
          </Suspense>
        ),
        children: [
          { path: '/dashboard', element: <DashboardPage /> },
          { path: '/profile', element: <ProfilePage /> },
          { path: '/profile/edit', element: <EditProfilePage /> },
          { path: '/profile/avatar', element: <AvatarSelectionPage /> },
          { path: '/profile/password', element: <ChangePasswordPage /> },
          { path: '/profile/notifications', element: <NotificationSettingsPage /> },
          { path: '/profile/activity', element: <MyActivityPage /> },
          { path: '/notifications', element: <NotificationsPage /> },
          { path: '/trips', element: <TripsPage /> },
          // Static segments are matched before the :tripId parameter.
          { path: '/trips/new', element: <CreateTripPage /> },
          { path: '/trips/archived', element: <ArchivedTripsPage /> },
          {
            path: '/trips/:tripId',
            element: <TripLayout />,
            children: [
              { index: true, element: <TripOverviewPage /> },
              { path: 'edit', element: <EditTripPage /> },
              { path: 'settings', element: <TripSettingsPage /> },
              { path: 'members', element: <TripMembersPage /> },
              { path: 'expenses', element: <TripExpensesPage /> },
              { path: 'expenses/new', element: <ExpenseEditorPage key="new" /> },
              { path: 'expenses/:expenseId', element: <ExpenseDetailsPage /> },
              { path: 'expenses/:expenseId/edit', element: <ExpenseEditorPage key="edit" /> },
              { path: 'settlements', element: <TripSettlementsPage /> },
              { path: 'activity', element: <TripActivityPage /> },
              { path: 'reports', element: <TripReportsPage /> },
            ],
          },
        ],
      },
    ],
  },
  // Invitation links work signed in or out; the page offers sign-in/registration.
  { path: '/invite', element: withSuspense(<InvitationPage />) },
  { path: '*', element: <NotFoundPage /> },
];

// A page that crashes shows a way out instead of a blank screen.
export const routes = [{ errorElement: <RouteError />, children: pages }];
