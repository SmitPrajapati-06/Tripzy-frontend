import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { SORT_OPTIONS } from '../utils/trips';

export const PAGE_SIZE = 12;
const DEFAULT_SORT = SORT_OPTIONS[0].value;
const NO_STATUSES = [];

/**
 * Trip list filters live in the URL (?q=&destination=&status=&sort=&page=) so
 * they survive refreshes, can be shared, and work with the back button.
 */
export function useTripQuery({ statuses = NO_STATUSES } = {}) {
  const [params, setParams] = useSearchParams();

  const view = useMemo(() => {
    const status = statuses.includes(params.get('status')) ? params.get('status') : 'all';
    const sortValue = SORT_OPTIONS.some((o) => o.value === params.get('sort')) ? params.get('sort') : DEFAULT_SORT;
    const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
    return {
      q: params.get('q') ?? '',
      destination: params.get('destination') ?? '',
      status,
      sortValue,
      page,
    };
  }, [params, statuses]);

  /** The query sent to the API (and used as the cache key). */
  const apiQuery = useMemo(() => {
    const [sort, order] = view.sortValue.split(':');
    return {
      q: view.q.trim() || undefined,
      destination: view.destination.trim() || undefined,
      statuses: view.status === 'all' ? undefined : [view.status],
      sort,
      order,
      page: view.page,
      pageSize: PAGE_SIZE,
    };
  }, [view]);

  const update = useCallback(
    (changes) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          const map = { q: 'q', destination: 'destination', status: 'status', sortValue: 'sort', page: 'page' };
          Object.entries(changes).forEach(([key, value]) => {
            const param = map[key];
            const isDefault =
              value === '' || value == null || (key === 'status' && value === 'all') || (key === 'sortValue' && value === DEFAULT_SORT) || (key === 'page' && value === 1);
            if (isDefault) next.delete(param);
            else next.set(param, String(value));
          });
          // Any filter change starts again from the first page.
          if (!('page' in changes)) next.delete('page');
          return next;
        },
        { replace: !('page' in changes) },
      );
    },
    [setParams],
  );

  const clearFilters = useCallback(() => update({ q: '', destination: '' }), [update]);
  const filtered = Boolean(view.q.trim() || view.destination.trim());

  return { view, apiQuery, update, clearFilters, filtered };
}
