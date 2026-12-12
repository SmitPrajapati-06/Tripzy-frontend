import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Calculator, ChevronDown, RefreshCw } from 'lucide-react';
import { Alert } from '../ui/Alert';
import { Button } from '../ui/Button';
import { Card, CardHeader } from '../ui/Card';
import { Spinner } from '../ui/Spinner';
import { UserAvatar } from '../avatar/UserAvatar';
import {
  fetchExpenseSplit,
  fetchSplitHistory,
  recalculateSplit,
  selectExpenseSplit,
  selectRecalculating,
  selectSplitHistory,
} from '../../features/expenses/expensesSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { SPLIT_TYPES, splitValueText } from '../../utils/expenses';
import { formatDate } from '../../utils/format';
import { formatMinor } from '../../utils/money';

/*
 * The server-calculated split of ONE expense: what each person paid, the share
 * assigned to them and their net for this expense. It is not a trip balance
 * (that adds up every expense, on the Settlements tab).
 */

const REASONS = {
  created: 'when the expense was added',
  updated: 'after an edit',
  recalculated: 'on request',
  backfill: 'for an expense saved earlier',
};

export function signedMinor(minor, currency) {
  if (minor > 0) return `+${formatMinor(minor, currency)}`;
  return formatMinor(minor, currency);
}

function NetBadge({ net, currency }) {
  const tone = net > 0 ? 'text-emerald-700' : net < 0 ? 'text-rose-600' : 'text-ink-soft';
  const meaning = net > 0 ? 'Receives' : net < 0 ? 'Owes' : 'Settled';
  return (
    <span className={`inline-flex shrink-0 flex-col items-end leading-tight ${tone}`}>
      <span className="whitespace-nowrap font-bold tabular-nums">{signedMinor(net, currency)}</span>
      <span className="text-[11px] font-semibold uppercase tracking-wide">{meaning}</span>
    </span>
  );
}

function PersonName({ row, wrap = false }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <UserAvatar avatarId={row.user.avatar_id} name={row.user.full_name} size="xs" ring={false} />
      <span className="min-w-0">
        <span className={`block font-semibold text-ink ${wrap ? '[overflow-wrap:anywhere]' : 'truncate'}`}>{row.user.full_name}</span>
        <span className="block text-xs text-ink-soft">
          {!row.is_participant ? 'Paid, not sharing' : !row.is_active_member ? 'Former member' : row.is_payer ? 'Paid and sharing' : 'Sharing'}
        </span>
      </span>
    </span>
  );
}

function HistoryPanel({ tripId, expenseId, currency }) {
  const dispatch = useDispatch();
  const history = useSelector(selectSplitHistory(expenseId));
  useEffect(() => {
    dispatch(fetchSplitHistory({ tripId, id: expenseId }));
  }, [dispatch, tripId, expenseId, history.stale]);
  if (history.status === 'failed') {
    return (
      <Alert variant="error">
        <p>{history.error?.message ?? 'The calculation history could not be loaded.'}</p>
        <Button variant="secondary" size="sm" className="mt-2" onClick={() => dispatch(fetchSplitHistory({ tripId, id: expenseId, force: true }))}>
          Try again
        </Button>
      </Alert>
    );
  }
  if (history.status === 'loading' && !history.items.length) {
    return (
      <div className="py-3 text-brand-600" role="status">
        <Spinner label="Loading calculation history" />
      </div>
    );
  }
  return (
    <ol className="space-y-3" aria-label="Calculation history">
      {history.items.map((c) => (
        <li key={c.id} className="rounded-2xl bg-brand-50/50 p-3 text-sm ring-1 ring-brand-100">
          <p className="font-semibold text-ink">
            Revision {c.revision}
            {c.is_current && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700">Current</span>}
          </p>
          <p className="text-xs text-ink-soft">
            {SPLIT_TYPES[c.split_type]?.short ?? c.split_type} · {formatMinor(c.amount_minor, currency)} · calculated {REASONS[c.reason] ?? ''}
            {c.calculated_by ? ` by ${c.calculated_by.full_name}` : ''} · {formatDate(c.calculated_at, { dateStyle: 'medium', timeStyle: 'short' })}
          </p>
          <ul className="mt-2 grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
            {c.allocations.map((a) => (
              <li key={a.user_id} className="flex justify-between gap-2">
                <span className="truncate text-ink-soft">{a.name ?? 'Former member'}</span>
                <span className="tabular-nums text-ink">
                  share {formatMinor(a.share_minor, currency)} · net {signedMinor(a.net_minor, currency)}
                </span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

export function SplitBreakdown({ tripId, expense }) {
  const dispatch = useDispatch();
  const entry = useSelector(selectExpenseSplit(expense.id));
  const busy = useSelector(selectRecalculating(expense.id));
  const [showHistory, setShowHistory] = useState(false);
  const split = entry.data;
  const currency = expense.currency;

  useEffect(() => {
    dispatch(fetchExpenseSplit({ tripId, id: expense.id }));
  }, [dispatch, tripId, expense.id, entry.stale]);

  const recalculate = async () => {
    const result = await dispatch(recalculateSplit({ tripId, id: expense.id }));
    if (recalculateSplit.fulfilled.match(result)) {
      dispatch(
        result.payload.recalculated
          ? toast.success(`Revision ${result.payload.split.revision} is now the current split.`, 'Split recalculated')
          : toast.info('Nothing changed: the saved split already matches this expense.', 'Split is up to date'),
      );
    } else if (result.payload) {
      dispatch(toast.error(result.payload.message ?? 'The split could not be recalculated.'));
    }
  };

  const canRecalculate = expense.can_edit;
  const method = SPLIT_TYPES[split?.split_type ?? expense.split_type];

  return (
    <Card aria-label="Split breakdown">
      <CardHeader
        icon={Calculator}
        title="Split breakdown"
        description={
          split?.revision
            ? `${method?.short ?? split.split_type} · calculated by Tripzy ${REASONS[split.reason] ?? ''} (revision ${split.revision})`
            : 'How this expense is shared'
        }
        action={
          canRecalculate && split ? (
            <Button variant="secondary" size="sm" icon={RefreshCw} loading={busy} loadingText="Recalculating…" onClick={recalculate}>
              Recalculate
            </Button>
          ) : null
        }
      />

      {entry.status === 'failed' && !split ? (
        <Alert variant="error" title="We couldn't load the split">
          <p>{entry.error?.message}</p>
          <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-2" onClick={() => dispatch(fetchExpenseSplit({ tripId, id: expense.id, force: true }))}>
            Try again
          </Button>
        </Alert>
      ) : !split ? (
        <div className="py-4 text-brand-600" role="status">
          <Spinner label="Loading split" />
        </div>
      ) : split.status === 'missing' ? (
        <Alert variant="warning" title="Not calculated yet">
          <p>
            This expense was saved before automatic splitting.{' '}
            {canRecalculate ? 'Recalculate to work out each person’s share.' : 'A trip admin or the person who added it can calculate it.'}
          </p>
        </Alert>
      ) : (
        <div className="space-y-4">
          {!split.expense_active && (
            <Alert variant="warning" title="Not counted">
              <p>This expense was deleted, so its split no longer counts anywhere. It’s kept here as a record.</p>
            </Alert>
          )}
          {split.status === 'stale' && (
            <Alert variant="warning" title="This split is out of date">
              <p>The calculation rules changed since it was saved. {canRecalculate ? 'Recalculate to update it.' : ''}</p>
            </Alert>
          )}

          {/* Wide screens: a real table. */}
          <div className="hidden sm:block">
            <table className="w-full text-sm">
              <caption className="sr-only">Paid, share and net for each person, for this expense only</caption>
              <thead>
                <tr className="border-b border-brand-100 text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
                  <th scope="col" className="pb-2 font-semibold">Person</th>
                  <th scope="col" className="pb-2 text-right font-semibold">Paid</th>
                  <th scope="col" className="pb-2 text-right font-semibold">Share</th>
                  <th scope="col" className="pb-2 text-right font-semibold">Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-100">
                {split.allocations.map((row) => (
                  <tr key={row.user.id} data-testid={`split-row-${row.user.id}`}>
                    <td className="max-w-0 py-2.5 pr-3">
                      <PersonName row={row} />
                    </td>
                    <td className="py-2.5 text-right tabular-nums text-ink">{formatMinor(row.paid_amount_minor, currency)}</td>
                    <td className="py-2.5 text-right tabular-nums text-ink">
                      <span className="font-semibold">{formatMinor(row.share_amount_minor, currency)}</span>
                      {row.rounding_adjustment_minor > 0 && <span className="text-brand-600">*</span>}
                      {(split.split_type === 'percentage' || split.split_type === 'shares') && row.is_participant && (
                        <span className="block text-xs text-ink-soft">{splitValueText(split.split_type, row.configured_value, currency)}</span>
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      <NetBadge net={row.net_amount_minor} currency={currency} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-brand-100 font-semibold text-ink">
                  <th scope="row" className="pt-3 text-left">Total</th>
                  <td className="pt-3 text-right tabular-nums">{formatMinor(split.total_paid_minor, currency)}</td>
                  <td className="pt-3 text-right tabular-nums">{formatMinor(split.total_share_minor, currency)}</td>
                  <td className="pt-3 text-right tabular-nums">{formatMinor(split.total_net_minor, currency)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Phones: one card per person. */}
          <ul className="space-y-2 sm:hidden" aria-label="Split per person">
            {split.allocations.map((row) => (
              <li key={row.user.id} className="rounded-2xl p-3 ring-1 ring-brand-100">
                <div className="flex items-start justify-between gap-3 text-sm">
                  <PersonName row={row} wrap />
                  <NetBadge net={row.net_amount_minor} currency={currency} />
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-ink-soft">Paid</dt>
                    <dd className="font-semibold tabular-nums text-ink">{formatMinor(row.paid_amount_minor, currency)}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-soft">Share</dt>
                    <dd className="font-semibold tabular-nums text-ink">
                      {formatMinor(row.share_amount_minor, currency)}
                      {row.rounding_adjustment_minor > 0 && <span className="text-brand-600">*</span>}
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
            <li className="flex justify-between px-1 text-sm font-semibold text-ink">
              <span>Total shared</span>
              <span className="tabular-nums">{formatMinor(split.total_share_minor, currency)}</span>
            </li>
          </ul>

          {split.remainder_minor > 0 && (
            <p className="text-xs text-ink-soft">
              * {formatMinor(split.amount_minor, currency)} doesn’t divide exactly, so {split.remainder_minor === 1 ? `${formatMinor(1, currency)} was` : `${split.remainder_minor} × ${formatMinor(1, currency)} were`}{' '}
              given to the marked {split.remainder_minor === 1 ? 'person' : 'people'} to keep the total exact. The same split always
              gives the same result.
            </p>
          )}
          <p className="rounded-2xl bg-brand-50/70 p-3 text-xs text-ink-soft ring-1 ring-brand-100">
            <strong className="text-ink">Net for this expense only</strong>: positive means the person should get money back, negative
            means they owe, zero means they’re settled for this expense. It isn’t anyone’s trip balance; that adds up every expense
            and is on the Settlements tab.
          </p>

          <div>
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              aria-expanded={showHistory}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-1 text-sm font-semibold text-brand-700 hover:text-brand-800"
            >
              <ChevronDown className={`size-4 transition ${showHistory ? 'rotate-180' : ''}`} aria-hidden="true" />
              Calculation history
            </button>
            {showHistory && (
              <div className="mt-2">
                <HistoryPanel tripId={tripId} expenseId={expense.id} currency={currency} />
              </div>
            )}
          </div>
        </div>
      )}
      {split?.status === 'missing' && canRecalculate && (
        <Button className="mt-4" icon={RefreshCw} loading={busy} loadingText="Calculating…" onClick={recalculate}>
          Calculate split
        </Button>
      )}
    </Card>
  );
}
