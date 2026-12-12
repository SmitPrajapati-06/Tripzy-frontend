import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router';
import { ArrowRight, CalendarDays, Luggage, MapPin, Plus, Search, Users } from 'lucide-react';
import { Button, ButtonLink } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Select } from '../ui/Select';
import { DebouncedField } from '../trips/TripListControls';
import { Pagination } from '../trips/Pagination';
import { StatusBadge } from '../trips/StatusBadge';
import { TripCardSkeleton } from '../skeletons';
import { TripCover } from '../trips/TripCover';
import { RoleBadge } from '../members/RoleBadge';
import { SectionError } from './Section';
import { TRIPS_PAGE_SIZE, fetchDashboardTrips, selectDashboard } from '../../features/dashboard/dashboardSlice';
import { useFresh } from '../../hooks/useFresh';
import { formatMinor } from '../../utils/money';
import { absMinor } from '../../utils/settlements';
import { formatDateRange, memberLabel } from '../../utils/trips';

const STATUSES = [
  { value: '', label: 'All statuses' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
];
const SORTS = [
  { value: 'recent_activity', label: 'Recent activity' },
  { value: 'start_date', label: 'Start date' },
  { value: 'name', label: 'Name (A–Z)' },
  { value: 'created_at', label: 'Newest first' },
];
const INITIAL = { q: '', status: '', sort: 'recent_activity', page: 1 };
const GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3';

function Balance({ minor, currency }) {
  if (minor === 0) return <span className="text-ink-soft">All settled</span>;
  return minor < 0 ? (
    <span className="text-rose-700">You owe {formatMinor(absMinor(minor), currency)}</span>
  ) : (
    <span className="text-emerald-700">You get back {formatMinor(minor, currency)}</span>
  );
}

export function DashboardTripCard({ trip }) {
  return (
    <article className="group relative flex min-w-0 flex-col overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-brand-100/70 transition focus-within:ring-2 focus-within:ring-brand-500 hover:-translate-y-0.5 hover:shadow-lg">
      <div className="relative h-32 overflow-hidden">
        <TripCover coverId={trip.cover_id} className="size-full transition duration-500 group-hover:scale-105" />
        <StatusBadge status={trip.status} className="absolute left-3 top-3 shadow-soft" />
        <RoleBadge role={trip.my_role} className="absolute right-3 top-3 shadow-soft" />
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <h3 className="truncate font-bold text-ink">
          <Link to={`/trips/${trip.id}`} className="outline-none after:absolute after:inset-0">
            {trip.name}
          </Link>
        </h3>
        <p className="flex items-center gap-1.5 text-sm text-ink-soft">
          <MapPin className="size-4 shrink-0 text-pop-pink" aria-hidden="true" />
          <span className="truncate">{trip.destination}</span>
        </p>
        <p className="flex items-center gap-1.5 text-sm text-ink-soft">
          <CalendarDays className="size-4 shrink-0 text-brand-500" aria-hidden="true" />
          <span className="truncate">{formatDateRange(trip.start_date, trip.end_date)}</span>
        </p>
        <p className="mb-3 flex items-center gap-1.5 text-sm text-ink-soft">
          <Users className="size-4 shrink-0 text-brand-500" aria-hidden="true" />
          {memberLabel(trip.member_count)}
        </p>
        <div className="mt-auto space-y-1 border-t border-brand-50 pt-3 text-sm">
          <p className="flex flex-wrap justify-between gap-x-2">
            <span className="text-ink-soft">Total expenses</span>
            <span className="font-bold tabular-nums text-ink">{formatMinor(trip.total_expenses_minor, trip.currency)}</span>
          </p>
          <p className="flex flex-wrap justify-between gap-x-2">
            <span className="text-ink-soft">My balance</span>
            <span className="font-bold tabular-nums">
              <Balance minor={trip.my_balance_minor} currency={trip.currency} />
            </span>
          </p>
        </div>
      </div>
    </article>
  );
}

export function DashboardTrips({ archivedCount }) {
  const dispatch = useDispatch();
  const list = useSelector(selectDashboard('trips'));
  const [query, setQuery] = useState(INITIAL);
  const update = useCallback((changes) => setQuery((q) => ({ ...q, page: 1, ...changes })), []);
  const onSearch = useCallback((q) => update({ q }), [update]);
  const load = () => dispatch(fetchDashboardTrips(query));
  useFresh(load, list.stale, JSON.stringify(query));

  // Data of a previous query doesn't count as "this query's result".
  const current = JSON.stringify(list.query) === JSON.stringify(query);
  const data = list.data;
  const pages = data?.pages ?? 0;
  useEffect(() => {
    if (current && list.status === 'succeeded' && pages > 0 && query.page > pages) update({ page: pages });
  }, [current, list.status, pages, query.page, update]);

  const filtered = Boolean(query.q || query.status);
  return (
    <section aria-labelledby="my-trips-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="my-trips-title" className="text-xl font-extrabold">
          My trips
        </h2>
        <div className="flex flex-wrap gap-2">
          <ButtonLink to="/trips" variant="ghost" size="sm">
            View all <ArrowRight className="inline size-4" aria-hidden="true" />
          </ButtonLink>
          <ButtonLink to="/trips/new" size="sm" icon={Plus}>
            New trip
          </ButtonLink>
        </div>
      </div>
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_11rem]">
        <DebouncedField label="Search trips" type="search" icon={Search} placeholder="Name or destination" maxLength={100} value={query.q} onCommit={onSearch} />
        <Select label="Status" options={STATUSES} value={query.status} onChange={(e) => update({ status: e.target.value })} />
        <Select label="Sort by" options={SORTS} value={query.sort} onChange={(e) => update({ sort: e.target.value })} />
      </div>

      {list.status === 'failed' && <SectionError what="your trips" error={list.error} onRetry={load} refresh={Boolean(data)} />}
      {!data ? (
        list.status !== 'failed' && (
          <div className={`${GRID} tz-delayed`} role="status">
            <span className="sr-only">Loading trips…</span>
            {[0, 1, 2].map((i) => (
              <TripCardSkeleton key={i} />
            ))}
          </div>
        )
      ) : data.items.length ? (
        <div className={`space-y-5 transition-opacity ${current ? '' : 'opacity-60'}`} aria-busy={list.status === 'loading' || undefined}>
          <div className={`${GRID} tz-stagger`}>
            {data.items.map((trip) => (
              <DashboardTripCard key={trip.id} trip={trip} />
            ))}
          </div>
          <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={TRIPS_PAGE_SIZE} onChange={(page) => update({ page })} />
        </div>
      ) : filtered ? (
        <EmptyState icon={Search} title="No trips match" description="Try another search or status.">
          <Button variant="secondary" onClick={() => setQuery(INITIAL)}>
            Clear filters
          </Button>
        </EmptyState>
      ) : (
        <EmptyState
          icon={Luggage}
          title={archivedCount ? 'No open trips' : 'No trips yet'}
          description={archivedCount ? 'All your trips are archived.' : 'Create your first trip and start planning with your crew.'}
        >
          <ButtonLink to={archivedCount ? '/trips/archived' : '/trips/new'} icon={archivedCount ? undefined : Plus}>
            {archivedCount ? 'View archived trips' : 'Create your first trip'}
          </ButtonLink>
        </EmptyState>
      )}
    </section>
  );
}
