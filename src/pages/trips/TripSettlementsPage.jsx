import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useOutletContext, useSearchParams } from 'react-router';
import {
  AlertTriangle,
  BellRing,
  HandCoins,
  History,
  Info,
  PartyPopper,
  RefreshCw,
  RotateCcw,
  Search,
  SearchX,
  SlidersHorizontal,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { Select } from '../../components/ui/Select';
import { TextField } from '../../components/ui/TextField';
import { DebouncedField } from '../../components/trips/TripListControls';
import { PersonRowsSkeleton } from '../../components/skeletons';
import { Pagination } from '../../components/trips/Pagination';
import {
  BalanceSummaryTiles,
  MemberBalanceCard,
  MemberBalanceSkeleton,
  SettlementRow,
  SuggestionItem,
  SummarySkeleton,
} from '../../components/settlements/SettlementBits';
import { RecordPaymentDialog, SettlementActionDialog, VERIFY_NOTE } from '../../components/settlements/SettlementDialogs';
import {
  cancelSettlement,
  confirmSettlement,
  fetchBalances,
  fetchHistory,
  fetchIncoming,
  fetchSuggestions,
  rejectSettlement,
  selectBalances,
  selectHistory,
  selectIncoming,
  selectSuggestions,
} from '../../features/settlements/settlementsSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { selectCurrentUser } from '../../features/user/userSlice';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { usePolling } from '../../hooks/usePolling';
import {
  HISTORY_PAGE_SIZE,
  POLL_INTERVAL_MS,
  SETTLEMENT_PERMISSIONS,
  SETTLEMENT_SORT_OPTIONS,
  STATUS_FILTERS,
  formatTime,
} from '../../utils/settlements';
import { can } from '../../utils/trips';

const UUID_RE = /^[0-9a-f-]{36}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const FILTER_KEYS = ['q', 'member', 'status', 'from', 'to'];

/** History filters live in the URL so they survive refreshes and the back button. */
function useHistoryQuery() {
  const [params, setParams] = useSearchParams();
  const view = useMemo(() => {
    const status = STATUS_FILTERS.some((o) => o.value && o.value === params.get('status')) ? params.get('status') : '';
    const sort = SETTLEMENT_SORT_OPTIONS.some((o) => o.value === params.get('sort')) ? params.get('sort') : 'newest';
    const day = (key) => (DATE_RE.test(params.get(key) ?? '') ? params.get(key) : '');
    return {
      q: params.get('q') ?? '',
      member: UUID_RE.test(params.get('member') ?? '') ? params.get('member') : '',
      status,
      dateFrom: day('from'),
      dateTo: day('to'),
      sort,
      page: Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1),
    };
  }, [params]);
  const apiQuery = useMemo(
    () => ({
      q: view.q.trim() || undefined,
      memberId: view.member || undefined,
      statuses: view.status ? [view.status] : undefined,
      dateFrom: view.dateFrom || undefined,
      dateTo: view.dateTo || undefined,
      sort: view.sort,
      page: view.page,
      pageSize: HISTORY_PAGE_SIZE,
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
          if ('member' in changes) set('member', changes.member);
          if ('status' in changes) set('status', changes.status);
          if ('dateFrom' in changes) set('from', changes.dateFrom);
          if ('dateTo' in changes) set('to', changes.dateTo);
          if ('sort' in changes) set('sort', changes.sort === 'newest' ? '' : changes.sort);
          if ('page' in changes) set('page', changes.page > 1 ? String(changes.page) : '');
          else next.delete('page');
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
  const activeFilters = [view.member, view.status, view.dateFrom, view.dateTo].filter(Boolean).length;
  return { view, apiQuery, update, reset, activeFilters, filtered: Boolean(activeFilters || view.q.trim()) };
}

function SectionTitle({ icon: Icon, title, description, action }) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
          <Icon className="size-[18px]" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h3 className="text-lg font-bold text-ink">{title}</h3>
          {description && <p className="text-sm text-ink-soft">{description}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

function IntegrityAlert({ integrity }) {
  return (
    <Alert variant="error" title="Balances need attention">
      <p>
        Some saved splits don’t match their expenses, so these numbers may be wrong. Nothing has been changed automatically. Suggested
        payments and recording new payments are paused until it’s fixed.
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {integrity.issues.map((issue, i) => (
          <li key={`${issue.code}-${issue.expense_id ?? i}`}>
            {issue.expense_id ? (
              <Link to={`../expenses/${issue.expense_id}`} className="font-semibold underline">
                {issue.expense_title}
              </Link>
            ) : (
              <strong>Trip totals</strong>
            )}
            : {issue.message}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm">
        Open each expense and use <strong>Recalculate</strong> on its split breakdown, or ask your administrator to run the balance
        reconciliation.
      </p>
    </Alert>
  );
}

function HistoryFilters({ view, update, people, id }) {
  return (
    <div id={id} className="grid grid-cols-1 gap-3 rounded-3xl bg-white p-4 shadow-soft ring-1 ring-brand-100/70 animate-fade-up sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
      <Select
        label="Member"
        options={[{ value: '', label: 'Anyone' }, ...people.map((m) => ({ value: m.user.id, label: m.user.full_name }))]}
        value={view.member}
        onChange={(e) => update({ member: e.target.value })}
      />
      <Select label="Status" options={STATUS_FILTERS} value={view.status} onChange={(e) => update({ status: e.target.value })} />
      <TextField label="From" type="date" value={view.dateFrom} max={view.dateTo || undefined} onChange={(e) => update({ dateFrom: e.target.value })} />
      <TextField label="To" type="date" value={view.dateTo} min={view.dateFrom || undefined} onChange={(e) => update({ dateTo: e.target.value })} />
    </div>
  );
}

const ACTION_THUNKS = { confirm: confirmSettlement, reject: rejectSettlement, cancel: cancelSettlement, reverse: cancelSettlement };
const ACTION_TOASTS = {
  confirm: ['Payment confirmed', 'Balances have been updated.'],
  reject: ['Payment rejected', 'It stays in the history and doesn’t change any balance.'],
  cancel: ['Payment cancelled', 'It no longer needs confirmation.'],
  reverse: ['Payment reversed', 'It no longer counts towards the balances.'],
};

export default function TripSettlementsPage() {
  const { trip } = useOutletContext();
  const dispatch = useDispatch();
  useDocumentTitle(`Settlements · ${trip.name}`);
  const me = useSelector(selectCurrentUser);
  const meId = me?.id;
  const balances = useSelector(selectBalances(trip.id));
  const suggestions = useSelector(selectSuggestions(trip.id));
  const incoming = useSelector(selectIncoming(trip.id));
  const history = useSelector(selectHistory(trip.id));
  const { view, apiQuery, update, reset, activeFilters, filtered } = useHistoryQuery();
  const [showFilters, setShowFilters] = useState(activeFilters > 0);
  const [recording, setRecording] = useState(null); // null | { prefill }
  const [pendingAction, setPendingAction] = useState(null); // { action, settlement }
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState(null);

  const archived = trip.status === 'archived';
  const canRecord = can(trip, SETTLEMENT_PERMISSIONS.participate) && !archived;
  const incomingQuery = useMemo(() => (meId ? { receiverId: meId, statuses: ['pending'], sort: 'oldest', pageSize: 50 } : null), [meId]);

  const load = useCallback(
    (force = false) => {
      dispatch(fetchBalances({ tripId: trip.id, force }));
      dispatch(fetchSuggestions({ tripId: trip.id, force }));
      if (incomingQuery) dispatch(fetchIncoming({ tripId: trip.id, query: incomingQuery, force }));
      dispatch(fetchHistory({ tripId: trip.id, query: apiQuery, force }));
    },
    [dispatch, trip.id, incomingQuery, apiQuery],
  );

  // Initial load, and again whenever something marked the data stale.
  useEffect(() => {
    load(false);
  }, [load, balances.stale, suggestions.stale, incoming.stale, history.stale]);
  // Other members' payments and confirmations: poll while the page is visible.
  usePolling(() => load(true), POLL_INTERVAL_MS);

  const data = balances.data;
  const firstLoad = !data && (balances.status === 'loading' || balances.status === 'idle');
  const refreshing = [balances, suggestions, incoming, history].some((r) => r.status === 'loading');
  const refreshFailed = data && balances.status === 'failed';
  const inconsistent = data && !data.integrity.ok;
  const incomingItems = (incoming.items ?? []).filter((s) => s.status === 'pending' && s.receiver.id === meId);

  const runAction = async (reason) => {
    const { action, settlement } = pendingAction;
    setActionBusy(true);
    setActionError(null);
    const result = await dispatch(ACTION_THUNKS[action]({ tripId: trip.id, id: settlement.id, reason }));
    setActionBusy(false);
    if (result.meta.requestStatus === 'fulfilled') {
      const [title, message] = ACTION_TOASTS[action];
      dispatch(toast.success(message, title));
      setPendingAction(null);
    } else if (result.payload?.status === 409) {
      // Someone else acted first: show the current state instead.
      dispatch(toast.error(result.payload.message, 'Already changed'));
      setPendingAction(null);
    } else {
      setActionError(result.payload?.fieldErrors?.reason ?? result.payload?.message ?? 'Please try again.');
    }
  };
  const openAction = (action, settlement) => {
    setActionError(null);
    setPendingAction({ action, settlement });
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-2xl font-extrabold tracking-tight text-ink">Settlements</h2>
          <p className="mt-1 text-sm text-ink-soft">Who owes whom on {trip.name}, and the payments that settle it.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-ink-soft" aria-live="polite">
            {refreshing ? 'Refreshing…' : balances.updatedAt ? `Updated ${formatTime(new Date(balances.updatedAt).toISOString())}` : ''}
          </p>
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => load(true)} disabled={refreshing} aria-label="Refresh balances">
            Refresh
          </Button>
          {canRecord && (
            <Button icon={Wallet} onClick={() => setRecording({ prefill: null })} disabled={!data || inconsistent} className="w-full sm:w-auto">
              Record payment
            </Button>
          )}
        </div>
      </div>

      <p className="flex items-start gap-2 rounded-2xl bg-brand-50/70 p-3 text-xs text-ink-soft ring-1 ring-brand-100">
        <Info className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden="true" />
        <span>
          Balances add up every active expense’s saved split and every <strong className="text-ink">confirmed</strong> payment. {VERIFY_NOTE}
        </span>
      </p>

      {archived && (
        <Alert variant="info" title="This trip is archived">
          <p>Balances and payments are read-only. Restore the trip to record or confirm payments.</p>
        </Alert>
      )}
      {refreshFailed && (
        <Alert variant="warning" title="Couldn’t refresh">
          <p>
            {balances.error?.message} Showing balances from {formatTime(new Date(balances.updatedAt).toISOString())}.
          </p>
        </Alert>
      )}

      {firstLoad ? (
        <>
          <SummarySkeleton />
          <MemberBalanceSkeleton />
        </>
      ) : !data ? (
        <Alert variant="error" title="We couldn't load balances">
          <p>{balances.error?.message}</p>
          <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-3" onClick={() => load(true)}>
            Try again
          </Button>
        </Alert>
      ) : (
        <>
          {inconsistent && <IntegrityAlert integrity={data.integrity} />}
          <BalanceSummaryTiles balances={data} />

          {incomingItems.length > 0 && (
            <section aria-labelledby="incoming-title">
              <SectionTitle
                icon={BellRing}
                title={<span id="incoming-title">Waiting for your confirmation</span>}
                description="Confirm only payments that have actually reached you."
              />
              <ul className="space-y-3" aria-label="Payments waiting for your confirmation">
                {incomingItems.map((s) => (
                  <SettlementRow key={s.id} s={s} meId={meId} onAction={openAction} />
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="suggestions-title">
            <SectionTitle
              icon={Sparkles}
              title={<span id="suggestions-title">Suggested payments</span>}
              description="A short set of payments that settles everyone. Practical, not guaranteed to be the fewest possible."
            />
            {inconsistent ? (
              <p className="text-sm text-ink-soft">Suggestions are paused until the balances above are fixed.</p>
            ) : suggestions.status === 'failed' && !suggestions.data ? (
              <Alert variant="error" title="We couldn't load suggestions">
                <p>{suggestions.error?.message}</p>
              </Alert>
            ) : !suggestions.data ? (
              <div className="tz-delayed" role="status" aria-busy="true" aria-label="Loading suggestions">
                <PersonRowsSkeleton rows={1} />
              </div>
            ) : suggestions.data.items.length === 0 ? (
              <EmptyState
                icon={PartyPopper}
                title={data.summary.expense_count ? 'Everyone is settled' : 'Nothing to settle yet'}
                description={
                  data.summary.expense_count
                    ? 'No one owes anything right now.'
                    : 'Add expenses and Tripzy will work out who should pay whom.'
                }
              />
            ) : (
              <ul className="space-y-3" aria-label="Suggested payments">
                {suggestions.data.items.map((item) => (
                  <SuggestionItem
                    key={`${item.payer.id}-${item.receiver.id}`}
                    item={item}
                    currency={data.currency}
                    meId={meId}
                    canRecord={canRecord}
                    onRecord={(prefill) => setRecording({ prefill })}
                  />
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="balances-title">
            <SectionTitle
              icon={Users}
              title={<span id="balances-title">Member balances</span>}
              description="Paid − share = net for expenses; confirmed payments then move it towards zero."
            />
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Member balances">
              {data.members.map((m) => (
                <MemberBalanceCard key={m.user.id} member={m} currency={data.currency} isMe={m.user.id === meId} />
              ))}
            </ul>
          </section>
        </>
      )}

      <section aria-labelledby="history-title" className="space-y-3">
        <SectionTitle icon={History} title={<span id="history-title">Payment history</span>} description="Every reported, recorded, rejected and cancelled payment." />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_13rem_auto]">
          <DebouncedField
            label="Search payments"
            type="search"
            icon={Search}
            placeholder="Search name, reference or note"
            maxLength={100}
            value={view.q}
            onCommit={(q) => update({ q })}
            className="[&_label]:sr-only"
          />
          <Select label="Sort payments" hideLabel options={SETTLEMENT_SORT_OPTIONS} value={view.sort} onChange={(e) => update({ sort: e.target.value })} />
          <Button
            variant="secondary"
            icon={SlidersHorizontal}
            className="h-12"
            aria-expanded={showFilters}
            aria-controls="settlement-filters"
            onClick={() => setShowFilters((v) => !v)}
          >
            Filters
            {activeFilters > 0 && <span className="ml-1 rounded-full bg-brand-600 px-2 py-0.5 text-xs font-bold text-white">{activeFilters}</span>}
          </Button>
        </div>
        {showFilters && <HistoryFilters id="settlement-filters" view={view} update={update} people={data?.members ?? []} />}
        <div className="flex flex-wrap items-center justify-end gap-3">
          {history.status === 'succeeded' && (
            <p className="text-sm text-ink-soft" aria-live="polite">
              {history.total} {history.total === 1 ? 'payment' : 'payments'}
              {filtered ? ' found' : ''}
            </p>
          )}
          {filtered && (
            <Button variant="ghost" size="sm" icon={RotateCcw} onClick={reset}>
              Reset filters
            </Button>
          )}
        </div>
        {history.status === 'failed' && !history.items.length ? (
          <Alert variant="error" title="We couldn't load the payment history">
            <p>{history.error?.message}</p>
            <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-3" onClick={() => load(true)}>
              Try again
            </Button>
          </Alert>
        ) : (history.status === 'loading' || history.status === 'idle') && !history.items.length ? (
          <div className="tz-delayed" role="status" aria-busy="true" aria-label="Loading payments">
            <PersonRowsSkeleton rows={2} />
          </div>
        ) : !history.items.length ? (
          <EmptyState
            icon={filtered ? SearchX : HandCoins}
            title={filtered ? 'No matching payments' : 'No payments yet'}
            description={filtered ? 'Try a different search or fewer filters.' : 'Payments you report or record will appear here.'}
          >
            {filtered && (
              <Button variant="secondary" icon={RotateCcw} onClick={reset}>
                Reset filters
              </Button>
            )}
          </EmptyState>
        ) : (
          <div className={`space-y-4 transition-opacity ${history.status === 'loading' ? 'opacity-60' : ''}`}>
            <ul className="space-y-3" aria-label="Payment history">
              {history.items.map((s) => (
                <SettlementRow key={s.id} s={s} meId={meId} onAction={openAction} />
              ))}
            </ul>
            <Pagination page={history.page} pages={history.pages} total={history.total} pageSize={HISTORY_PAGE_SIZE} onChange={(page) => update({ page })} />
          </div>
        )}
      </section>

      {inconsistent && canRecord && (
        <p className="flex items-center gap-2 text-xs text-rose-700">
          <AlertTriangle className="size-4" aria-hidden="true" /> Recording payments is paused until the balances are fixed.
        </p>
      )}

      <RecordPaymentDialog
        open={Boolean(recording)}
        onClose={() => setRecording(null)}
        trip={trip}
        balances={data}
        meId={meId}
        prefill={recording?.prefill ?? null}
      />
      <SettlementActionDialog
        action={pendingAction?.action}
        settlement={pendingAction?.settlement}
        meId={meId}
        busy={actionBusy}
        error={actionError}
        onSubmit={runAction}
        onClose={() => setPendingAction(null)}
      />
    </div>
  );
}
