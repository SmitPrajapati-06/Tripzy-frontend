import { TripTabSkeleton } from '../../components/skeletons';
import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate, useOutletContext, useParams } from 'react-router';
import { CalendarDays, History, Pencil, RefreshCw, SearchX, StickyNote, Trash2, UserRound, Users, Wallet } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Spinner } from '../../components/ui/Spinner';
import { UserAvatar } from '../../components/avatar/UserAvatar';
import { BackLink } from '../../components/trips/TripsHeader';
import { CategoryIcon, DeleteExpenseDialog } from '../../components/expenses/ExpenseBits';
import { SplitBreakdown } from '../../components/expenses/SplitBreakdown';
import {
  deleteExpense,
  fetchExpense,
  fetchExpenseHistory,
  selectExpenseById,
  selectExpenseDetail,
  selectExpenseHistory,
} from '../../features/expenses/expensesSlice';
import { toast } from '../../features/notifications/notificationSlice';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { SPLIT_TYPES, describeChanges, describeExpenseEvent, formatExpenseDate, splitValueText } from '../../utils/expenses';
import { formatDate } from '../../utils/format';
import { formatMinor } from '../../utils/money';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const stamp = (value) => formatDate(value, { dateStyle: 'medium', timeStyle: 'short' });

function Person({ user, active = true, right }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <UserAvatar avatarId={user.avatar_id} name={user.full_name} size="xs" ring={false} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink">{user.full_name}</p>
        {!active && <p className="text-xs text-ink-soft">No longer in this trip</p>}
      </div>
      {right && <span className="shrink-0 text-sm font-bold tabular-nums text-ink">{right}</span>}
    </li>
  );
}

function HistoryList({ tripId, expense }) {
  const dispatch = useDispatch();
  const history = useSelector(selectExpenseHistory(expense.id));
  useEffect(() => {
    if (history.remote) dispatch(fetchExpense({ tripId, id: expense.id })); // someone changed it
    dispatch(fetchExpenseHistory({ tripId, id: expense.id }));
  }, [dispatch, tripId, expense.id, history.stale, history.remote]);

  return (
    <Card aria-label="History">
      <CardHeader icon={History} title="History" description="Every change to this expense, newest first." />
      {history.status === 'failed' ? (
        <Alert variant="error">
          <p>{history.error?.message}</p>
          <Button variant="secondary" size="sm" className="mt-2" onClick={() => dispatch(fetchExpenseHistory({ tripId, id: expense.id, force: true }))}>
            Try again
          </Button>
        </Alert>
      ) : history.status === 'loading' && !history.items.length ? (
        <div className="py-4 text-brand-600" role="status">
          <Spinner label="Loading history" />
        </div>
      ) : (
        <ol className="relative space-y-4 border-l-2 border-brand-100 pl-5">
          {history.items.map((entry) => (
            <li key={entry.id} className="relative">
              <span className="absolute -left-[27px] top-1 size-3 rounded-full bg-brand-500 ring-4 ring-white" aria-hidden="true" />
              <p className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">{describeExpenseEvent(entry)}</p>
              <p className="text-xs text-ink-soft">{stamp(entry.created_at)}</p>
              {entry.action === 'expense_updated' && (
                <ul className="mt-2 space-y-1 rounded-2xl bg-brand-50/60 p-3 text-xs text-ink-soft ring-1 ring-brand-100">
                  {describeChanges(entry.details.changes, expense.currency).map((change) => (
                    <li key={change.label} className="[overflow-wrap:anywhere]">
                      <span className="font-semibold text-ink">{change.label}: </span>
                      {change.text ?? (
                        <>
                          <span className="line-through decoration-rose-300">{change.from || 'none'}</span> → <span className="text-ink">{change.to || 'none'}</span>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export default function ExpenseDetailsPage() {
  const { trip } = useOutletContext();
  const { expenseId } = useParams();
  const { pathname } = useLocation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const valid = UUID_RE.test(expenseId ?? '');
  const expense = useSelector(selectExpenseById(expenseId));
  const detail = useSelector(selectExpenseDetail(expenseId));
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useDocumentTitle(expense ? `${expense.title} · ${trip.name}` : 'Expense');

  // Always revalidate: someone else may have changed it.
  useEffect(() => {
    if (valid) dispatch(fetchExpense({ tripId: trip.id, id: expenseId }));
  }, [dispatch, trip.id, expenseId, valid]);

  if (!valid || (detail.status === 'failed' && detail.error?.status === 404) || detail.status === 'deleted') {
    return (
      <div className="mx-auto max-w-xl py-6">
        <EmptyState icon={SearchX} title="Expense not found" description="It may have been deleted, or the link is wrong.">
          <ButtonLink to={`/trips/${trip.id}/expenses`}>Back to expenses</ButtonLink>
        </EmptyState>
      </div>
    );
  }
  if (!expense) {
    if (detail.status === 'failed') {
      return (
        <Alert variant="error" title="We couldn't load this expense">
          <p>{detail.error?.message}</p>
          <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-3" onClick={() => dispatch(fetchExpense({ tripId: trip.id, id: expenseId }))}>
            Try again
          </Button>
        </Alert>
      );
    }
    return <TripTabSkeleton pathname={pathname} label="Loading expense" />;
  }

  const currency = expense.currency;
  const deleted = expense.status === 'deleted';
  const split = SPLIT_TYPES[expense.split_type];
  const paidTotal = expense.payers.reduce((sum, p) => sum + p.amount_minor, 0);

  const confirmDelete = async () => {
    setDeleting(true);
    const result = await dispatch(deleteExpense({ tripId: trip.id, id: expense.id }));
    setDeleting(false);
    if (deleteExpense.fulfilled.match(result)) {
      setConfirming(false);
      dispatch(toast.success(`“${expense.title}” was deleted.`, 'Expense deleted'));
      navigate(`/trips/${trip.id}/expenses`, { replace: true });
    } else {
      dispatch(toast.error(result.payload?.message ?? 'The expense could not be deleted.'));
    }
  };

  return (
    <div className="space-y-5 animate-fade-up">
      <BackLink to={`/trips/${trip.id}/expenses`}>Back to expenses</BackLink>

      {deleted && (
        <Alert variant="warning" title="This expense was deleted">
          <p>
            {expense.deleted_by?.full_name ?? 'Someone'} deleted it on {stamp(expense.deleted_at)}. It’s excluded from every total and
            calculation; only trip admins can see this record.
          </p>
        </Alert>
      )}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <CategoryIcon category={expense.category} size="lg" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{expense.category.name}</p>
              <h2 className="mt-0.5 text-2xl font-extrabold tracking-tight text-ink [overflow-wrap:anywhere]">{expense.title}</h2>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-soft">
                <CalendarDays className="size-4" aria-hidden="true" />
                {formatExpenseDate(expense.expense_date, expense.expense_time, { weekday: true })}
              </p>
            </div>
          </div>
          <div className="sm:text-right">
            <p className={`text-3xl font-extrabold tabular-nums sm:text-4xl ${deleted ? 'text-ink-soft line-through' : 'bg-gradient-to-r from-brand-700 to-pop-pink bg-clip-text text-transparent'}`}>
              {formatMinor(expense.amount_minor, currency)}
            </p>
            <p className="text-xs text-ink-soft">{currency}</p>
          </div>
        </div>
        {(expense.can_edit || expense.can_delete) && (
          <div className="mt-5 flex flex-col gap-2 border-t border-brand-100 pt-5 sm:flex-row sm:justify-end">
            {expense.can_edit && (
              <ButtonLink to="edit" variant="secondary" icon={Pencil}>
                Edit expense
              </ButtonLink>
            )}
            {expense.can_delete && (
              <Button variant="danger" icon={Trash2} onClick={() => setConfirming(true)}>
                Delete
              </Button>
            )}
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card aria-label="Paid by">
          <CardHeader icon={Wallet} title="Paid by" description={`${expense.payers.length} ${expense.payers.length === 1 ? 'person' : 'people'} paid`} />
          <ul className="divide-y divide-brand-100">
            {expense.payers.map((p) => (
              <Person key={p.user.id} user={p.user} active={p.is_active_member} right={formatMinor(p.amount_minor, currency)} />
            ))}
          </ul>
          <p className="mt-3 flex justify-between border-t border-brand-100 pt-3 text-sm font-semibold text-ink">
            <span>Total paid</span>
            <span className="tabular-nums">{formatMinor(paidTotal, currency)}</span>
          </p>
        </Card>
        <Card aria-label="Split between">
          <CardHeader icon={Users} title="Split between" description={`${expense.participant_count} ${expense.participant_count === 1 ? 'person' : 'people'} · ${split?.short ?? expense.split_type}`} />
          <ul className="divide-y divide-brand-100">
            {expense.participants.map((p) => (
              <Person
                key={p.user.id}
                user={p.user}
                active={p.is_active_member}
                right={splitValueText(expense.split_type, p.split_value, currency)}
              />
            ))}
          </ul>
          <p className="mt-3 rounded-2xl bg-brand-50/70 p-3 text-xs text-ink-soft ring-1 ring-brand-100">
            {expense.split_type === 'equal'
              ? 'Shared equally. '
              : `Split by ${split?.label.toLowerCase() ?? 'custom values'}. `}
            Each person’s exact share is in the split breakdown below.
          </p>
        </Card>
      </div>

      <SplitBreakdown tripId={trip.id} expense={expense} />

      {expense.description && (
        <Card>
          <CardHeader icon={StickyNote} title="Notes" />
          <p className="whitespace-pre-line text-sm text-ink [overflow-wrap:anywhere]">{expense.description}</p>
        </Card>
      )}

      <Card>
        <CardHeader icon={UserRound} title="Record" />
        <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-ink-soft">Added by</dt>
            <dd className="font-semibold text-ink">
              {expense.created_by.full_name} · {stamp(expense.created_at)}
            </dd>
          </div>
          <div>
            <dt className="text-ink-soft">Last updated</dt>
            <dd className="font-semibold text-ink">
              {expense.updated_by ? `${expense.updated_by.full_name} · ${stamp(expense.updated_at)}` : 'Not edited since it was added'}
            </dd>
          </div>
        </dl>
      </Card>

      <HistoryList tripId={trip.id} expense={expense} />

      <DeleteExpenseDialog expense={expense} open={confirming} busy={deleting} onConfirm={confirmDelete} onClose={() => setConfirming(false)} />
    </div>
  );
}
