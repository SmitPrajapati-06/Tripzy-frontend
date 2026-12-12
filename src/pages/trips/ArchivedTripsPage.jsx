import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Archive, ArrowLeft } from 'lucide-react';
import { ButtonLink } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { TripListControls } from '../../components/trips/TripListControls';
import { TripResults } from '../../components/trips/TripResults';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { PAGE_SIZE, useTripQuery } from '../../hooks/useTripQuery';
import { fetchArchivedTrips, selectListTrips, selectTripList } from '../../features/trips/tripsSlice';
import { TripsHeader } from '../../components/trips/TripsHeader';

const selectArchived = selectListTrips('archived');
const selectArchivedList = selectTripList('archived');

export default function ArchivedTripsPage() {
  useDocumentTitle('Archived trips');
  const dispatch = useDispatch();
  const { view, apiQuery, update, clearFilters, filtered } = useTripQuery();
  const list = useSelector(selectArchivedList);
  const trips = useSelector(selectArchived);

  useEffect(() => {
    dispatch(fetchArchivedTrips({ query: apiQuery }));
  }, [dispatch, apiQuery, list.stale]);

  useEffect(() => {
    if (list.status === 'succeeded' && list.pages > 0 && view.page > list.pages) update({ page: list.pages });
  }, [list.status, list.pages, view.page, update]);

  return (
    <div className="animate-fade-up">
      <TripsHeader
        title="Archived trips"
        description="Archived trips are read-only and kept safe. Restore one any time from its settings."
        actions={
          <ButtonLink to="/trips" variant="secondary" icon={ArrowLeft}>
            Back to my trips
          </ButtonLink>
        }
      />
      <div className="mb-6">
        <TripListControls query={view} onChange={update} />
      </div>
      <TripResults
        list={list}
        trips={trips}
        pageSize={PAGE_SIZE}
        filtered={filtered}
        onRetry={() => dispatch(fetchArchivedTrips({ query: apiQuery, force: true }))}
        onClearFilters={clearFilters}
        onPage={(page) => {
          update({ page });
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        emptyState={
          <EmptyState icon={Archive} title="No archived trips" description="When you archive a trip it moves here, out of your main list." />
        }
      />
    </div>
  );
}
