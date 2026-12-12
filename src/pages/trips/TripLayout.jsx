import { Suspense, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { NavLink, Outlet, useLocation, useParams } from 'react-router';
import {
  BarChart3,
  CalendarDays,
  HandCoins,
  History,
  LayoutDashboard,
  MapPin,
  Pencil,
  ReceiptText,
  RefreshCw,
  Settings,
  SearchX,
  Users,
} from 'lucide-react';
import { ButtonLink, Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { EmptyState } from '../../components/ui/EmptyState';
import { TripDetailsSkeleton, TripTabSkeleton } from '../../components/skeletons';
import { TripCover } from '../../components/trips/TripCover';
import { StatusBadge } from '../../components/trips/StatusBadge';
import { BackLink } from '../../components/trips/TripsHeader';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useTripUpdates } from '../../hooks/useRealtime';
import { fetchTrip, selectTripById, selectTripDetail } from '../../features/trips/tripsSlice';
import { PERMISSIONS, can, formatDateRange } from '../../utils/trips';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function TripNotFound() {
  return (
    <div className="mx-auto max-w-xl py-10 animate-fade-up">
      <EmptyState
        icon={SearchX}
        heading="h1"
        title="Trip not found"
        description="This trip doesn't exist, was deleted, or you're not a member of it."
      >
        <ButtonLink to="/trips">Go to my trips</ButtonLink>
      </EmptyState>
    </div>
  );
}

function TripTabs({ trip }) {
  const tabClass = ({ isActive }) =>
    `flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold transition sm:px-4 ${
      isActive ? 'border-brand-600 text-brand-700' : 'border-transparent text-ink-soft hover:text-brand-700'
    }`;
  return (
    <nav aria-label="Trip sections" className="-mx-4 mb-6 overflow-x-auto border-b border-brand-100 px-4 sm:mx-0 sm:px-0">
      <div className="flex min-w-max">
        <NavLink to="." end className={tabClass}>
          <LayoutDashboard className="size-4" aria-hidden="true" /> Overview
        </NavLink>
        <NavLink to="members" className={tabClass}>
          <Users className="size-4" aria-hidden="true" /> Members
          <span className="rounded-full bg-brand-50 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-brand-600">{trip.member_count}</span>
        </NavLink>
        <NavLink to="expenses" className={tabClass}>
          <ReceiptText className="size-4" aria-hidden="true" /> Expenses
        </NavLink>
        <NavLink to="settlements" className={tabClass}>
          <HandCoins className="size-4" aria-hidden="true" /> Settlements
        </NavLink>
        <NavLink to="activity" className={tabClass}>
          <History className="size-4" aria-hidden="true" /> Activity
        </NavLink>
        {can(trip, PERMISSIONS.reports) && (
          <NavLink to="reports" className={tabClass}>
            <BarChart3 className="size-4" aria-hidden="true" /> Reports
          </NavLink>
        )}
        {can(trip, PERMISSIONS.manage) && (
          <NavLink to="settings" className={tabClass}>
            <Settings className="size-4" aria-hidden="true" /> Settings
          </NavLink>
        )}
      </div>
    </nav>
  );
}

function TripHero({ trip }) {
  const editable = can(trip, PERMISSIONS.manage) && trip.status !== 'archived';
  return (
    <section className="relative mb-6 overflow-hidden rounded-[2rem] bg-ink shadow-soft">
      <TripCover coverId={trip.cover_id} className="absolute inset-0 size-full" loading="eager" />
      <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/35 to-ink/5" aria-hidden="true" />
      <div className="relative flex min-h-56 flex-col justify-end gap-4 p-5 text-white sm:min-h-72 sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={trip.status} />
          {trip.status === 'archived' && <span className="text-xs font-semibold text-white/80">Read-only</span>}
        </div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-3xl font-extrabold tracking-tight [overflow-wrap:anywhere] sm:text-4xl">{trip.name}</h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/85 sm:text-base">
              <span className="flex items-center gap-1.5">
                <MapPin className="size-4" aria-hidden="true" /> {trip.destination}
              </span>
              <span className="flex items-center gap-1.5">
                <CalendarDays className="size-4" aria-hidden="true" /> {formatDateRange(trip.start_date, trip.end_date)}
              </span>
            </p>
          </div>
          {editable && (
            <ButtonLink to="edit" variant="secondary" icon={Pencil} className="shrink-0">
              Edit trip
            </ButtonLink>
          )}
        </div>
      </div>
    </section>
  );
}

export default function TripLayout() {
  const { tripId } = useParams();
  const dispatch = useDispatch();
  const validId = UUID_RE.test(tripId ?? '');
  const trip = useSelector(selectTripById(tripId));
  const detail = useSelector(selectTripDetail(tripId));
  useDocumentTitle(trip ? trip.name : 'Trip');

  // Always revalidate on open: another member may have changed the trip.
  useEffect(() => {
    if (validId) dispatch(fetchTrip(tripId));
  }, [dispatch, tripId, validId]);

  // Live updates while the trip is open. Not under a form: it keeps what it was loaded with.
  useTripUpdates(validId ? tripId : null);
  const { pathname } = useLocation();
  const editing = /\/(edit|new)$/.test(pathname);
  useEffect(() => {
    if (validId && detail.stale && !editing) dispatch(fetchTrip(tripId));
  }, [dispatch, tripId, validId, detail.stale, editing]);

  if (!validId || (detail.status === 'failed' && detail.error?.status === 404)) return <TripNotFound />;

  if (!trip) {
    if (detail.status === 'failed') {
      return (
        <Alert variant="error" title="We couldn't load this trip">
          <p>{detail.error?.message}</p>
          <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-3" onClick={() => dispatch(fetchTrip(tripId))}>
            Try again
          </Button>
        </Alert>
      );
    }
    return <TripDetailsSkeleton pathname={pathname} />;
  }

  return (
    <div className="animate-fade-up">
      <BackLink to={trip.status === 'archived' ? '/trips/archived' : '/trips'}>
        {trip.status === 'archived' ? 'Back to archived trips' : 'Back to my trips'}
      </BackLink>
      <TripHero trip={trip} />
      <TripTabs trip={trip} />
      {/* A tab opened for the first time: the trip's header and tabs stay. */}
      <Suspense fallback={<TripTabSkeleton pathname={pathname} />}>
        <Outlet context={{ trip }} />
      </Suspense>
    </div>
  );
}
