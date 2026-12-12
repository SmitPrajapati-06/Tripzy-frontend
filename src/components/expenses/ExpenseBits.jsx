import { Link } from 'react-router';
import { AlertTriangle, CalendarDays, Clock3, ReceiptText, Trash2, UserRound, Users, Wallet } from 'lucide-react';
import { ExpenseRowsSkeleton, StatTilesSkeleton } from '../skeletons';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { categoryIcon, categoryTone, formatExpenseDate, payersLine } from '../../utils/expenses';
import { formatMinor } from '../../utils/money';

const TILE_SIZES = { sm: 'size-10 rounded-2xl [&_svg]:size-5', md: 'size-12 rounded-2xl [&_svg]:size-6', lg: 'size-14 rounded-3xl [&_svg]:size-7' };

export function CategoryIcon({ category, size = 'md', className = '' }) {
  const Icon = categoryIcon(category);
  return (
    <span className={`grid shrink-0 place-items-center ${TILE_SIZES[size]} ${categoryTone(category)} ${className}`} aria-hidden="true">
      <Icon />
    </span>
  );
}

function SummaryCard({ icon: Icon, label, value, hint, tone }) {
  return (
    <div className="min-w-0 rounded-3xl bg-white p-4 shadow-soft ring-1 ring-brand-100/70 sm:p-5">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">
        <span className={`grid size-7 place-items-center rounded-xl ${tone}`}>
          <Icon className="size-4" aria-hidden="true" />
        </span>
        {label}
      </div>
      <p className="mt-3 truncate text-xl font-extrabold tabular-nums text-ink sm:text-2xl" title={typeof value === 'string' ? value : undefined}>
        {value}
      </p>
      {hint && <p className="mt-0.5 truncate text-xs text-ink-soft">{hint}</p>}
    </div>
  );
}

export function ExpenseSummaryCards({ summary, loading }) {
  if (loading && !summary) {
    return (
      <div className="tz-delayed" role="status" aria-busy="true" aria-label="Loading summary">
        <StatTilesSkeleton />
      </div>
    );
  }
  if (!summary) return null;
  const latest = summary.latest;
  return (
    <section aria-label="Expense summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <SummaryCard
        icon={Wallet}
        tone="bg-brand-100 text-brand-600"
        label="Total recorded"
        value={formatMinor(summary.total_amount_minor, summary.currency)}
        hint="Sum of all expenses"
      />
      <SummaryCard icon={ReceiptText} tone="bg-orange-100 text-orange-600" label="Expenses" value={summary.expense_count} hint="Recorded so far" />
      <SummaryCard
        icon={Users}
        tone="bg-emerald-100 text-emerald-600"
        label="Contributors"
        value={summary.contributor_count}
        hint={summary.contributor_count === 1 ? 'person has paid' : 'people have paid'}
      />
      <SummaryCard
        icon={Clock3}
        tone="bg-sky-100 text-sky-600"
        label="Most recent"
        value={latest ? formatMinor(latest.amount_minor, summary.currency) : '—'}
        hint={latest ? `${latest.title} · ${formatExpenseDate(latest.expense_date)}` : 'Nothing yet'}
      />
    </section>
  );
}

/** `mark`: "new" or "changed" since the reader last saw the list. */
export function ExpenseListItem({ expense, to, mark }) {
  const deleted = expense.status === 'deleted';
  return (
    <li className={mark && `tz-${mark}`}>
      <Link
        to={to}
        className="group flex items-start gap-3 rounded-3xl bg-white p-4 shadow-soft ring-1 ring-brand-100/70 transition hover:-translate-y-0.5 hover:ring-brand-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:items-center sm:gap-4 sm:p-5"
      >
        <CategoryIcon category={expense.category} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <p className="min-w-0 font-bold text-ink [overflow-wrap:anywhere] group-hover:text-brand-700">{expense.title}</p>
            <p className={`shrink-0 text-right font-extrabold tabular-nums ${deleted ? 'text-ink-soft line-through' : 'text-ink'}`}>
              {formatMinor(expense.amount_minor, expense.currency)}
            </p>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
            <span className="flex min-w-0 items-center gap-1">
              <Wallet className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Paid by {payersLine(expense.payers)}</span>
            </span>
            <span className="flex items-center gap-1">
              <CalendarDays className="size-3.5" aria-hidden="true" />
              {formatExpenseDate(expense.expense_date)}
            </span>
            <span className="flex items-center gap-1">
              <Users className="size-3.5" aria-hidden="true" />
              {expense.participant_count} {expense.participant_count === 1 ? 'person' : 'people'}
            </span>
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-ink-soft/80">
            <span className="inline-flex items-center gap-1">
              <UserRound className="size-3" aria-hidden="true" /> Added by {expense.created_by.full_name}
            </span>
            {expense.updated_by && !deleted && <span>· edited</span>}
            {deleted && (
              <span className="rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-600 ring-1 ring-rose-200">Deleted</span>
            )}
          </p>
        </div>
      </Link>
    </li>
  );
}

export function ExpenseListSkeleton({ rows = 4 }) {
  return (
    <div className="tz-delayed" role="status" aria-busy="true" aria-label="Loading expenses">
      <ExpenseRowsSkeleton rows={rows} />
    </div>
  );
}

export function DeleteExpenseDialog({ expense, open, busy, onConfirm, onClose }) {
  if (!expense) return null;
  return (
    <ConfirmDialog
      open={open}
      title="Delete this expense?"
      description="Are you sure you want to delete this expense?"
      confirmLabel="Delete expense"
      busyLabel="Deleting…"
      icon={Trash2}
      busy={busy}
      onConfirm={onConfirm}
      onClose={onClose}
    >
      <div className="flex items-center gap-3 rounded-2xl bg-brand-50/60 p-3 ring-1 ring-brand-100">
        <CategoryIcon category={expense.category} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink [overflow-wrap:anywhere]">{expense.title}</p>
          <p className="text-xs text-ink-soft">{expense.category.name}</p>
        </div>
        <p className="shrink-0 font-extrabold tabular-nums text-ink">{formatMinor(expense.amount_minor, expense.currency)}</p>
      </div>
      <p className="mt-3 flex gap-2 text-sm text-ink-soft">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden="true" />
        It will no longer be included in the trip’s totals or any future calculations. Its history is kept, and trip admins can
        still see the deleted record.
      </p>
    </ConfirmDialog>
  );
}
