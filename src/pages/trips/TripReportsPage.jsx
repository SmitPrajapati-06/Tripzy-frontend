import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useOutletContext } from 'react-router';
import { FileSpreadsheet, FileText, Plus, ReceiptText, RefreshCw, RotateCcw, SearchX } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button, ButtonLink } from '../../components/ui/Button';
import { ReportSkeleton } from '../../components/skeletons';
import { EmptyState } from '../../components/ui/EmptyState';
import { CsvDialog, MemberReportDialog } from '../../components/reports/ReportDialogs';
import { ActiveRange, ReportFilters } from '../../components/reports/ReportFilters';
import {
  BudgetSection,
  CategorySection,
  DataCheckAlert,
  MemberSection,
  StaleWarning,
  SummaryCards,
  TopExpensesSection,
  TrendSection,
} from '../../components/reports/ReportSections';
import { fetchExpenseCategories, selectExpenseCategories } from '../../features/expenses/expensesSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { fetchTrip } from '../../features/trips/tripsSlice';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useReport } from '../../hooks/useReport';
import { useReportQuery } from '../../hooks/useReportQuery';
import { useTripMembers } from '../../hooks/useTripMembers';
import { reportService } from '../../services/reportService';
import { tripService } from '../../services/tripService';
import { getErrorMessage } from '../../utils/apiErrors';
import { canAddExpense } from '../../utils/expenses';
import { formatMinor } from '../../utils/money';
import { PERIODS, periodText, saveFile } from '../../utils/reports';
import { PERMISSIONS, can } from '../../utils/trips';

const MAX_TRIP_PAGES = 10;

/** Every trip that can be chosen: the user's own, archived ones last. */
function useTripChoices() {
  const [trips, setTrips] = useState([]);
  useEffect(() => {
    let live = true;
    const all = async (fetchPage) => {
      const items = [];
      for (let page = 1; page <= MAX_TRIP_PAGES; page += 1) {
        const data = await fetchPage({ page, pageSize: 50 });
        items.push(...data.items);
        if (page >= data.pages) break;
      }
      return items;
    };
    // Without this list the page still works, for the trip that's open.
    Promise.allSettled([all(tripService.list), all(tripService.listArchived)]).then(([current, archived]) => {
      if (live) setTrips([...(current.value ?? []), ...(archived.value ?? [])]);
    });
    return () => {
      live = false;
    };
  }, []);
  return trips;
}

function filterText({ view, amounts, currency, categories, people }) {
  const name = (id) => people.find((p) => p.id === id)?.full_name ?? 'someone else';
  const parts = [];
  if (view.categories.length) parts.push(view.categories.map((id) => categories.find((c) => c.id === id)?.name ?? id).join(', '));
  if (view.paidBy) parts.push(`paid by ${name(view.paidBy)}`);
  if (view.participant) parts.push(`shared by ${name(view.participant)}`);
  if (amounts.min !== undefined) parts.push(`from ${formatMinor(amounts.min, currency)}`);
  if (amounts.max !== undefined) parts.push(`up to ${formatMinor(amounts.max, currency)}`);
  return parts.join(' · ');
}

export default function TripReportsPage() {
  const { trip } = useOutletContext();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  useDocumentTitle(`Reports · ${trip.name}`);
  const { currency } = trip;
  const query = useReportQuery(currency);
  const { view, filters, overviewQuery, topQuery, amounts, update, reset } = query;
  const overview = useReport(trip.id, 'overview', overviewQuery);
  const top = useReport(trip.id, 'top', topQuery);
  const trips = useTripChoices();
  const categories = useSelector(selectExpenseCategories);
  const members = useTripMembers(trip.id);
  const [csvOpen, setCsvOpen] = useState(false);
  const [exporting, setExporting] = useState(null); // 'pdf' or a CSV report while its file is being made
  const [inspected, setInspected] = useState(null);

  useEffect(() => {
    dispatch(fetchExpenseCategories({ tripId: trip.id }));
  }, [dispatch, trip.id]);
  useEffect(() => setInspected(null), [trip.id]);
  // The page that was open no longer exists (expenses were deleted): show the last one.
  useEffect(() => {
    if (top.data && top.status === 'succeeded' && top.data.pages > 0 && view.page > top.data.pages) update({ page: top.data.pages });
  }, [top.data, top.status, view.page, update]);

  const { data, loading, error } = overview;
  const people = useMemo(() => {
    const known = new Map(members.users.map((u) => [u.id, u]));
    data?.members.forEach((m) => known.has(m.user.id) || known.set(m.user.id, m.user));
    return [...known.values()];
  }, [members.users, data]);

  const rangeText = data ? periodText(data.scope.period) : PERIODS.find((p) => p.value === view.period).label;
  const narrowed = filterText({ view, amounts, currency, categories: categories.items, people });
  const everything = [rangeText, narrowed].filter(Boolean).join(' · ');

  const changeTrip = (id) => {
    // Dates make sense on any trip; people and the rest belong to this one.
    navigate({ pathname: `/trips/${id}/reports`, search: query.datesOnly() });
  };

  const exportFile = async (kind) => {
    setExporting(kind);
    try {
      const file = await (kind === 'pdf' ? reportService.pdf(trip.id, filters) : reportService.csv(trip.id, filters, kind));
      saveFile(file);
      dispatch(toast.success(file.name, 'Report downloaded'));
      setCsvOpen(false);
    } catch (problem) {
      dispatch(toast.error(getErrorMessage(problem), 'The report wasn’t downloaded'));
      if (problem.response?.status === 404) dispatch(fetchTrip(trip.id));
    } finally {
      setExporting(null);
    }
  };

  const refreshAll = () => {
    overview.reload();
    top.reload();
  };
  const invalid = error?.status === 422;
  const canExport = Boolean(data) && !exporting;
  const empty = data && data.summary.expense_count === 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h2 className="text-2xl font-extrabold tracking-tight text-ink">Reports &amp; Analytics</h2>
          <p className="mt-1 text-sm text-ink-soft">See where the money went, who paid, and how it compares with the budget.</p>
        </div>
        <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:flex">
          <Button icon={FileText} loading={exporting === 'pdf'} loadingText="Preparing…" disabled={!canExport} onClick={() => exportFile('pdf')}>
            Export PDF
          </Button>
          <Button variant="secondary" icon={FileSpreadsheet} disabled={!canExport} onClick={() => setCsvOpen(true)}>
            Export CSV
          </Button>
        </div>
      </div>

      <ReportFilters trip={trip} trips={trips} onTrip={changeTrip} query={query} categories={categories.items} people={people} />

      {!data && loading && <ReportSkeleton />}
      {!data && !loading && (
        <Alert variant="error" title={invalid ? 'These filters can’t be used' : 'We couldn’t load this report'}>
          <p>{error?.message}</p>
          {Object.values(error?.fieldErrors ?? {}).map((message) => message !== error.message && <p key={message}>{message}</p>)}
          {invalid ? (
            <Button variant="secondary" size="sm" icon={RotateCcw} className="mt-3" onClick={reset}>
              Reset filters
            </Button>
          ) : (
            <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-3" onClick={refreshAll}>
              Try again
            </Button>
          )}
        </Alert>
      )}

      {data && (
        <div className={`space-y-5 transition-opacity ${loading && overview.key !== overview.dataKey ? 'opacity-60' : ''}`} aria-busy={loading || undefined}>
          {overview.status === 'failed' && <StaleWarning message={error?.message} onRetry={refreshAll} />}
          <ActiveRange text={rangeText} filters={narrowed} updating={loading} />
          <DataCheckAlert check={data.check} />
          <SummaryCards summary={data.summary} budget={data.budget} currency={currency} />
          {empty ? (
            <EmptyState
              icon={data.scope.filtered ? SearchX : ReceiptText}
              title={data.scope.filtered ? 'No expenses match' : 'No expenses yet'}
              description={data.scope.filtered ? 'Nothing was spent in these dates, or the filters leave nothing over.' : 'Charts appear here as soon as someone adds an expense.'}
            >
              {data.scope.filtered ? (
                <Button variant="secondary" icon={RotateCcw} onClick={reset}>
                  Show everything
                </Button>
              ) : (
                canAddExpense(trip) && (
                  <ButtonLink to={`/trips/${trip.id}/expenses/new`} icon={Plus}>
                    Add an expense
                  </ButtonLink>
                )
              )}
            </EmptyState>
          ) : (
            <>
              <CategorySection categories={data.categories} total={data.summary.total_expenses_minor} currency={currency} />
              <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                <TrendSection trend={data.trend} currency={currency} onGranularity={(granularity) => update({ granularity })} />
                <BudgetSection
                  budget={data.budget}
                  currency={currency}
                  filtered={data.scope.filtered}
                  editUrl={can(trip, PERMISSIONS.manage) && trip.status !== 'archived' ? `/trips/${trip.id}/edit` : null}
                />
              </div>
            </>
          )}
          <MemberSection members={data.members} currency={currency} hasExpenses={!empty} onInspect={setInspected} />
          {empty ? (
            <BudgetSection
              budget={data.budget}
              currency={currency}
              filtered={data.scope.filtered}
              editUrl={can(trip, PERMISSIONS.manage) && trip.status !== 'archived' ? `/trips/${trip.id}/edit` : null}
            />
          ) : (
            <TopExpensesSection
              report={top}
              tripId={trip.id}
              currency={currency}
              sort={view.sort}
              onSort={(sort) => update({ sort })}
              onPage={(page) => update({ page })}
            />
          )}
        </div>
      )}

      <CsvDialog open={csvOpen} busy={exporting} rangeText={everything} onExport={exportFile} onClose={() => setCsvOpen(false)} />
      {inspected && (
        <MemberReportDialog
          key={inspected}
          tripId={trip.id}
          userId={inspected}
          name={people.find((p) => p.id === inspected)?.full_name ?? 'Member'}
          filters={filters}
          rangeText={everything}
          currency={currency}
          onClose={() => setInspected(null)}
        />
      )}
    </div>
  );
}
