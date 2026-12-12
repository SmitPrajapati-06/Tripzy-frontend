import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { parseAmount } from '../utils/money';
import { GRANULARITIES, PERIODS, TOP_PAGE_SIZE, TOP_SORTS } from '../utils/reports';

const UUID_RE = /^[0-9a-f-]{36}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const FILTER_KEYS = ['period', 'from', 'to', 'category', 'paid_by', 'participant', 'min', 'max', 'page'];

const amountOf = (text, currency) => (text ? parseAmount(text, { currency, allowZero: true }) : {});

/** The report's filters live in the URL, so they survive refreshes and the back button. */
export function useReportQuery(currency) {
  const [params, setParams] = useSearchParams();
  // The URL changes a moment after it's asked to: a second quick change builds on the first.
  const latest = useRef(params);
  useEffect(() => {
    latest.current = params;
  }, [params]);

  const view = useMemo(() => {
    const oneOf = (key, options, fallback) => (options.includes(params.get(key)) ? params.get(key) : fallback);
    const matching = (key, re) => (re.test(params.get(key) ?? '') ? params.get(key) : '');
    return {
      period: oneOf('period', PERIODS.map((p) => p.value), 'all'),
      dateFrom: matching('from', DATE_RE),
      dateTo: matching('to', DATE_RE),
      categories: params.getAll('category').filter((c) => /^[a-z_]{1,32}$/.test(c)).slice(0, 12),
      paidBy: matching('paid_by', UUID_RE),
      participant: matching('participant', UUID_RE),
      min: params.get('min') ?? '',
      max: params.get('max') ?? '',
      granularity: oneOf('by', Object.keys(GRANULARITIES), 'auto'),
      sort: oneOf('sort', TOP_SORTS.map((s) => s.value), 'amount_desc'),
      page: Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1),
    };
  }, [params]);

  const amounts = useMemo(() => {
    const min = amountOf(view.min, currency);
    const max = amountOf(view.max, currency);
    const upsideDown = min.minor !== undefined && max.minor !== undefined && min.minor > max.minor;
    return {
      min: min.minor,
      max: upsideDown ? undefined : max.minor,
      minError: min.error,
      maxError: upsideDown ? 'Must be at least the minimum' : max.error,
    };
  }, [view.min, view.max, currency]);

  /** What every report and every export is asked for. */
  const filters = useMemo(
    () => ({
      period: view.period,
      dateFrom: view.dateFrom || undefined,
      dateTo: view.dateTo || undefined,
      categories: view.categories.length ? view.categories : undefined,
      paidBy: view.paidBy || undefined,
      participant: view.participant || undefined,
      min: amounts.min,
      max: amounts.max,
    }),
    [view.period, view.dateFrom, view.dateTo, view.categories, view.paidBy, view.participant, amounts.min, amounts.max],
  );
  const overviewQuery = useMemo(() => ({ ...filters, granularity: view.granularity }), [filters, view.granularity]);
  const topQuery = useMemo(() => ({ ...filters, sort: view.sort, page: view.page, pageSize: TOP_PAGE_SIZE }), [filters, view.sort, view.page]);

  const update = useCallback(
    (changes) =>
      setParams(
        () => {
          const next = new URLSearchParams(latest.current);
          const set = (key, value) => (value ? next.set(key, value) : next.delete(key));
          if ('period' in changes) {
            set('period', changes.period === 'all' ? '' : changes.period);
            set('from', changes.dateFrom);
            set('to', changes.dateTo);
          }
          if ('toggleCategory' in changes) {
            const chosen = new Set(next.getAll('category'));
            if (!chosen.delete(changes.toggleCategory)) chosen.add(changes.toggleCategory);
            next.delete('category');
            chosen.forEach((c) => next.append('category', c));
          }
          if ('paidBy' in changes) set('paid_by', changes.paidBy);
          if ('participant' in changes) set('participant', changes.participant);
          if ('min' in changes) set('min', changes.min.trim());
          if ('max' in changes) set('max', changes.max.trim());
          if ('granularity' in changes) set('by', changes.granularity);
          if ('sort' in changes) set('sort', changes.sort === 'amount_desc' ? '' : changes.sort);
          if ('page' in changes) set('page', changes.page > 1 ? String(changes.page) : '');
          else if (!('granularity' in changes)) next.delete('page');
          latest.current = next;
          return next;
        },
        { replace: !('page' in changes), preventScrollReset: true },
      ),
    [setParams],
  );
  const reset = useCallback(
    () =>
      setParams(() => {
        const next = new URLSearchParams(latest.current);
        FILTER_KEYS.forEach((key) => next.delete(key));
        latest.current = next;
        return next;
      }),
    [setParams],
  );

  /** Just the dates, for the address of another trip's report. */
  const datesOnly = useCallback(() => {
    const kept = new URLSearchParams();
    for (const key of ['period', 'from', 'to']) if (latest.current.get(key)) kept.set(key, latest.current.get(key));
    return kept.toString();
  }, []);

  const moreFilters = view.categories.length + [view.paidBy, view.participant, view.min, view.max].filter(Boolean).length;
  return { view, filters, overviewQuery, topQuery, amounts, update, reset, datesOnly, moreFilters };
}
