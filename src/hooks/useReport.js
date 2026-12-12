import { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchReport, reportKey, selectReport } from '../features/reports/reportsSlice';
import { useFresh } from './useFresh';

/** One part of a trip's report: loaded on open, for new filters, and when the trip's data changed. */
export function useReport(tripId, part, query) {
  const dispatch = useDispatch();
  const report = useSelector(selectReport(tripId, part));
  const key = reportKey(query);
  const load = useCallback(() => dispatch(fetchReport({ tripId, part, query })), [dispatch, tripId, part, query]);
  useFresh(load, report.stale, `${tripId}${key}`);
  return { ...report, loading: report.status === 'loading' || report.status === 'idle', reload: load };
}
