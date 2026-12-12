import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useOutletContext, useSearchParams } from 'react-router';
import { Info, Plus, ReceiptText, RefreshCw, RotateCcw, Search, SearchX, SlidersHorizontal, Trash2 } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button, ButtonLink } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { Select } from '../../components/ui/Select';
import { TextField } from '../../components/ui/TextField';
import { DebouncedField } from '../../components/trips/TripListControls';
import { Pagination } from '../../components/trips/Pagination';
import { CategoryIcon, ExpenseListItem, ExpenseListSkeleton, ExpenseSummaryCards } from '../../components/expenses/ExpenseBits';
import {
  fetchExpenseCategories,
  fetchExpenses,
  fetchExpenseSummary,
  selectExpenseCategories,
  selectExpenseEntities,
  selectExpenseList,
  selectExpenseSummary,
} from '../../features/expenses/expensesSlice';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useListChanges } from '../../hooks/useListChanges';
import { useTripMembers } from '../../hooks/useTripMembers';
import { EXPENSE_PERMISSIONS, EXPENSE_SORT_OPTIONS, PAGE_SIZE, canAddExpense } from '../../utils/expenses';
import { can } from '../../utils/trips';

const UUID_RE = /^[0-9a-f-]{36}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const FILTER_KEYS = ['q', 'category', 'paid_by', 'participant', 'created_by', 'from', 'to'];

/** Expense filters live in the URL so they survive refreshes and the back button. */
function useExpenseQuery() {
  const [params, setParams] = useSearchParams();
  const view = useMemo(() => {
    const sort = EXPENSE_SORT_OPTIONS.some((o) => o.value === params.get('sort')) ? params.get('sort') : 'newest';
    const uuid = (key) => (UUID_RE.test(params.get(key) ?? '') ? params.get(key) : '');
    const day = (key) => (DATE_RE.test(params.get(key) ?? '') ? params.get(key) : '');
    return {
      q: params.get('q') ?? '',
      categories: params.getAll('category').filter((c) => /^[a-z_]{1,32}$/.test(c)),
      paidBy: uuid('paid_by'),
      participant: uuid('participant'),
      createdBy: uuid('created_by'),
      dateFrom: day('from'),
      dateTo: day('to'),
      sort,
      status: params.get('show') === 'deleted' ? 'deleted' : 'active',
      page: Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1),
    };
  }, [params]);

  const apiQuery = useMemo(
    () => ({
      q: view.q.trim() || undefined,
      categories: view.categories.length ? view.categories : undefined,
      paidBy: view.paidBy || undefined,
      participant: view.participant || undefined,
      createdBy: view.createdBy || undefined,
      dateFrom: view.dateFrom || undefined,
      dateTo: view.dateTo || undefined,
      sort: view.sort,
      status: view.status === 'deleted' ? 'deleted' : undefined,
      page: view.page,
      pageSize: PAGE_SIZE,
    }),
    [view],
  );

  const update = useCallback(
    (changes) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          const set = (key, value) => (value ? next.set(key, value) : next.delete(key));
          if ('q' in changes) set('q', changes.q);
          if ('categories' in changes) {
            next.delete('category');
            changes.categories.forEach((c) => next.append('category', c));
          }
          if ('paidBy' in changes) set('paid_by', changes.paidBy);
          if ('participant' in changes) set('participant', changes.participant);
          if ('createdBy' in changes) set('created_by', changes.createdBy);
          if ('dateFrom' in changes) set('from', changes.dateFrom);
          if ('dateTo' in changes) set('to', changes.dateTo);
          if ('sort' in changes) set('sort', changes.sort === 'newest' ? '' : changes.sort);
          if ('status' in changes) set('show', changes.status === 'deleted' ? 'deleted' : '');
          if ('page' in changes) set('page', changes.page > 1 ? String(changes.page) : '');
          else next.delete('page'); // any filter change starts from page 1
          return next;
        },
        { replace: !('page' in changes) },
      );
    },
    [setParams],
  );

  const reset = useCallback(() => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      [...FILTER_KEYS, 'page'].forEach((k) => next.delete(k));
      return next;
    });
  }, [setParams]);

  const activeFilters =
    view.categories.length + [view.paidBy, view.participant, view.createdBy, view.dateFrom, view.dateTo].filter(Boolean).length;
  return { view, apiQuery, update, reset, activeFilters, filtered: Boolean(activeFilters || view.q.trim()) };
}

function FiltersPanel({ view, update, categories, members, id }) {
  const people = [{ value: '', label: 'Anyone' }, ...members.map((m) => ({ value: m.id, label: m.full_name }))];
  const toggleCategory = (categoryId) => {
    const set = new Set(view.categories);
    if (set.has(categoryId)) set.delete(categoryId);
    else set.add(categoryId);
    update({ categories: [...set] });
  };
  return (
    <div id={id} className="space-y-4 rounded-3xl bg-white p-4 shadow-soft ring-1 ring-brand-100/70 animate-fade-up sm:p-5">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ink">Category</legend>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => {
            const on = view.categories.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleCategory(c.id)}
                className={`inline-flex min-h-9 items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm font-semibold ring-1 transition ${
                  on ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-ink ring-brand-200 hover:bg-brand-50'
                }`}
              >
                <CategoryIcon category={c} size="sm" className="!size-7 !rounded-full [&_svg]:!size-4" />
                {c.name}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Select label="Paid by" options={people} value={view.paidBy} onChange={(e) => update({ paidBy: e.target.value })} />
        <Select label="Participant" options={people} value={view.participant} onChange={(e) => update({ participant: e.target.value })} />
        <Select label="Added by" options={people} value={view.createdBy} onChange={(e) => update({ createdBy: e.target.value })} />
        <TextField
          label="From"
          type="date"
          value={view.dateFrom}
          max={view.dateTo || undefined}
          onChange={(e) => update({ dateFrom: e.target.value })}
        />
        <TextField label="To" type="date" value={view.dateTo} min={view.dateFrom || undefined} onChange={(e) => update({ dateTo: e.target.value })} />
      </div>
    </div>
  );
}

export default function TripExpensesPage() {
  const { trip } = useOutletContext();
  const dispatch = useDispatch();
  useDocumentTitle(`Expenses · ${trip.name}`);
  const { view, apiQuery, update, reset, activeFilters, filtered } = useExpenseQuery();
  const [showFilters, setShowFilters] = useState(activeFilters > 0);
  const list = useSelector(selectExpenseList(trip.id));
  const summary = useSelector(selectExpenseSummary(trip.id));
  const entities = useSelector(selectExpenseEntities);
  const categories = useSelector(selectExpenseCategories);
  const { users: members } = useTripMembers(trip.id);
  const isAdmin = can(trip, EXPENSE_PERMISSIONS.manageAll);
  const canAdd = canAddExpense(trip);

  useEffect(() => {
    dispatch(fetchExpenseCategories({ tripId: trip.id }));
  }, [dispatch, trip.id]);
  useEffect(() => {
    dispatch(fetchExpenses({ tripId: trip.id, query: apiQuery }));
  }, [dispatch, trip.id, apiQuery, list.stale]);
  useEffect(() => {
    dispatch(fetchExpenseSummary({ tripId: trip.id }));
  }, [dispatch, trip.id, summary.stale]);

  const expenses = list.ids.map((id) => entities[id]).filter(Boolean);
  const changes = useListChanges(`${trip.id}:${view.status}`, expenses);
  const deletedView = view.status === 'deleted';
  const loading = list.status === 'loading' || list.status === 'idle';
  const noExpensesAtAll = !deletedView && !filtered && list.status === 'succeeded' && list.total === 0;
  const retry = () => {
    dispatch(fetchExpenses({ tripId: trip.id, query: apiQuery, force: true }));
    dispatch(fetchExpenseSummary({ tripId: trip.id, force: true }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-2xl font-extrabold tracking-tight text-ink">Expenses</h2>
          <p className="mt-1 text-sm text-ink-soft">Every shared cost on {trip.name}, in one place.</p>
        </div>
        {canAdd && (
          <ButtonLink to="new" icon={Plus} className="w-full sm:w-auto">
            Add expense
          </ButtonLink>
        )}
      </div>

      {summary.status === 'failed' && !summary.data ? (
        <Alert variant="error" title="We couldn't load the summary">
          <p>{summary.error?.message}</p>
        </Alert>
      ) : (
        <ExpenseSummaryCards summary={summary.data} loading={summary.status === 'loading'} />
      )}
      <p className="flex items-start gap-2 text-xs text-ink-soft">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <span>
          These are recorded expenses. See who owes whom, and record payments, on the{' '}
          <Link to="../settlements" className="font-semibold text-brand-700 underline">
            Settlements
          </Link>{' '}
          tab.
        </span>
      </p>

      {!noExpensesAtAll && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_13rem_auto]">
            <DebouncedField
              label="Search expenses"
              type="search"
              icon={Search}
              placeholder="Search title, notes, payer or category"
              maxLength={100}
              value={view.q}
              onCommit={(q) => update({ q })}
              className="[&_label]:sr-only"
            />
            <Select label="Sort expenses" hideLabel options={EXPENSE_SORT_OPTIONS} value={view.sort} onChange={(e) => update({ sort: e.target.value })} />
            <Button
              variant="secondary"
              icon={SlidersHorizontal}
              className="h-12"
              aria-expanded={showFilters}
              aria-controls="expense-filters"
              onClick={() => setShowFilters((v) => !v)}
            >
              Filters
              {activeFilters > 0 && (
                <span className="ml-1 rounded-full bg-brand-600 px-2 py-0.5 text-xs font-bold text-white">{activeFilters}</span>
              )}
            </Button>
          </div>
          {showFilters && (
            <FiltersPanel id="expense-filters" view={view} update={update} categories={categories.items} members={members} />
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {isAdmin ? (
              <div role="group" aria-label="Which expenses" className="inline-flex rounded-full bg-brand-50 p-1 ring-1 ring-brand-100">
                {[
                  ['active', 'Active'],
                  ['deleted', 'Deleted'],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={view.status === value}
                    onClick={() => update({ status: value })}
                    className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                      view.status === value ? 'bg-white text-brand-700 shadow-soft' : 'text-ink-soft hover:text-brand-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-3">
              {list.status === 'succeeded' && (
                <p className="text-sm text-ink-soft" aria-live="polite">
                  {list.total} {list.total === 1 ? 'expense' : 'expenses'}
                  {filtered ? ' found' : ''}
                </p>
              )}
              {filtered && (
                <Button variant="ghost" size="sm" icon={RotateCcw} onClick={reset}>
                  Reset filters
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {list.status === 'failed' ? (
        <Alert variant="error" title="We couldn't load expenses">
          <p>{list.error?.message}</p>
          <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-3" onClick={retry}>
            Try again
          </Button>
        </Alert>
      ) : loading && !expenses.length ? (
        <ExpenseListSkeleton />
      ) : noExpensesAtAll ? (
        <EmptyState
          icon={ReceiptText}
          title="No expenses yet"
          description="Start adding your shared expenses and keep everything organized."
        >
          {canAdd ? (
            <ButtonLink to="new" icon={Plus}>
              Add the first expense
            </ButtonLink>
          ) : (
            <p className="text-sm text-ink-soft">Members and admins of this trip can add expenses.</p>
          )}
        </EmptyState>
      ) : !expenses.length ? (
        <EmptyState
          icon={deletedView && !filtered ? Trash2 : SearchX}
          title={deletedView && !filtered ? 'No deleted expenses' : 'No matching expenses'}
          description={deletedView && !filtered ? 'Deleted expenses will appear here.' : 'Try a different search or fewer filters.'}
        >
          {filtered && (
            <Button variant="secondary" icon={RotateCcw} onClick={reset}>
              Reset filters
            </Button>
          )}
        </EmptyState>
      ) : (
        <div className={`space-y-5 transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading || undefined}>
          <ul className="space-y-3">
            {expenses.map((expense) => (
              <ExpenseListItem key={expense.id} expense={expense} to={expense.id} mark={changes[expense.id]} />
            ))}
          </ul>
          <Pagination page={list.page} pages={list.pages} total={list.total} pageSize={PAGE_SIZE} onChange={(page) => update({ page })} />
        </div>
      )}
    </div>
  );
}
