import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Archive, Luggage, Plus } from 'lucide-react';
import { ButtonLink } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { TripListControls } from '../../components/trips/TripListControls';
import { TripResults } from '../../components/trips/TripResults';
import { TripsHeader } from '../../components/trips/TripsHeader';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { PAGE_SIZE, useTripQuery } from '../../hooks/useTripQuery';
import { fetchTrips, fetchTripStats, selectListTrips, selectTripList, selectTripStats } from '../../features/trips/tripsSlice';
import { TRIP_STATUS } from '../../utils/trips';

const TABS = ['all', 'upcoming', 'active', 'completed'];
const TAB_STATUSES = TABS.slice(1);
const selectMainTrips = selectListTrips('main');
const selectMainList = selectTripList('main');

function StatusTabs({ value, counts, onChange }) {
  return (
    <div role="tablist" aria-label="Filter trips by status" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {TABS.map((tab) => {
        const selected = value === tab;
        const label = tab === 'all' ? 'All trips' : TRIP_STATUS[tab].label;
        const count = counts ? (tab === 'all' ? counts.total : counts[tab]) : null;
        return (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab)}
            className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
              selected ? 'bg-ink text-white shadow-soft' : 'bg-white text-ink-soft ring-1 ring-brand-100 hover:bg-brand-50 hover:text-brand-700'
            }`}
          >
            {tab !== 'all' && <span className={`size-2 rounded-full ${TRIP_STATUS[tab].dot}`} aria-hidden="true" />}
            {label}
            {count != null && (
              <span className={`rounded-full px-1.5 text-xs tabular-nums ${selected ? 'bg-white/20' : 'bg-brand-50 text-brand-700'}`}>{count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

const EMPTY_COPY = {
  all: { title: 'No trips yet', description: 'Create your first trip and start planning with your crew.' },
  upcoming: { title: 'No upcoming trips', description: 'Trips that start in the future show up here.' },
  active: { title: 'No active trips', description: 'A trip becomes active automatically on its start date.' },
  completed: { title: 'No completed trips', description: 'Mark an active trip as completed once you are back home.' },
};

export default function TripsPage() {
  useDocumentTitle('My trips');
  const dispatch = useDispatch();
  const { view, apiQuery, update, clearFilters, filtered } = useTripQuery({ statuses: TAB_STATUSES });
  const list = useSelector(selectMainList);
  const trips = useSelector(selectMainTrips);
  const stats = useSelector(selectTripStats);

  useEffect(() => {
    dispatch(fetchTrips({ query: apiQuery }));
  }, [dispatch, apiQuery, list.stale]);

  useEffect(() => {
    dispatch(fetchTripStats());
  }, [dispatch, stats.stale]);

  // A page that no longer exists (e.g. after deleting the last trip on it).
  useEffect(() => {
    if (list.status === 'succeeded' && list.pages > 0 && view.page > list.pages) update({ page: list.pages });
  }, [list.status, list.pages, view.page, update]);

  const copy = EMPTY_COPY[view.status];

  return (
    <div className="animate-fade-up">
      <TripsHeader
        title="My trips"
        description="Every trip you're part of, in one place."
        actions={
          <>
            <ButtonLink to="/trips/archived" variant="secondary" icon={Archive}>
              Archived{stats.data ? ` (${stats.data.archived})` : ''}
            </ButtonLink>
            <ButtonLink to="/trips/new" icon={Plus}>
              Create trip
            </ButtonLink>
          </>
        }
      />
      <div className="mb-6 space-y-4">
        <StatusTabs value={view.status} counts={stats.data} onChange={(status) => update({ status })} />
        <TripListControls query={view} onChange={update} />
      </div>
      <TripResults
        list={list}
        trips={trips}
        pageSize={PAGE_SIZE}
        filtered={filtered}
        onRetry={() => dispatch(fetchTrips({ query: apiQuery, force: true }))}
        onClearFilters={clearFilters}
        onPage={(page) => {
          update({ page });
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        emptyState={
          <EmptyState icon={Luggage} title={copy.title} description={copy.description}>
            {view.status === 'all' && (
              <ButtonLink to="/trips/new" icon={Plus}>
                Create your first trip
              </ButtonLink>
            )}
          </EmptyState>
        }
      />
    </div>
  );
}
