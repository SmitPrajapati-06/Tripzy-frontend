import { RefreshCw, SearchX } from 'lucide-react';
import { Alert } from '../ui/Alert';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Pagination } from './Pagination';
import { TripCardsSkeleton } from '../skeletons';
import { TripCard, TripGrid } from './TripCard';

/**
 * Loading / error / empty / no-match / results states for a trip list.
 * `emptyState` is shown when the user has no trips at all for this view;
 * a filtered search with no hits gets its own "no matches" message instead.
 */
export function TripResults({ list, trips, pageSize, filtered, onRetry, onClearFilters, onPage, emptyState }) {
  const loading = list.status === 'loading' || list.status === 'idle';

  if (list.status === 'failed' && !trips.length) {
    return (
      <Alert variant="error" title="We couldn't load your trips">
        <p>{list.error?.message ?? 'Something went wrong.'}</p>
        <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-3" onClick={onRetry}>
          Try again
        </Button>
      </Alert>
    );
  }

  if (loading && !trips.length) {
    return (
      <div role="status" aria-live="polite" className="tz-delayed">
        <span className="sr-only">Loading trips…</span>
        <TripCardsSkeleton count={Math.min(pageSize, 6)} />
      </div>
    );
  }

  if (!trips.length) {
    return filtered ? (
      <EmptyState icon={SearchX} title="No trips match your search" description="Try a different name or destination, or clear the filters.">
        <Button variant="secondary" onClick={onClearFilters}>
          Clear filters
        </Button>
      </EmptyState>
    ) : (
      emptyState
    );
  }

  return (
    <div className="space-y-6">
      <p className="sr-only" role="status" aria-live="polite">
        {list.total} {list.total === 1 ? 'trip' : 'trips'} found
      </p>
      <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading || undefined}>
        <TripGrid>
          {trips.map((trip) => (
            <TripCard key={trip.id} trip={trip} />
          ))}
        </TripGrid>
      </div>
      <Pagination page={list.page} pages={list.pages} total={list.total} pageSize={pageSize} onChange={onPage} />
    </div>
  );
}
