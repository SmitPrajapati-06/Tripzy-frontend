import { ExpenseRowsSkeleton } from '../skeletons';
import { Link } from 'react-router';
import { AlertTriangle, Calculator, ChartColumn, ChartPie, PiggyBank, ReceiptText, Target, TrendingUp, Users, Wallet } from 'lucide-react';
import { Alert } from '../ui/Alert';
import { Button } from '../ui/Button';
import { Card, CardHeader } from '../ui/Card';
import { Select } from '../ui/Select';
import { UserAvatar } from '../avatar/UserAvatar';
import { CategoryIcon } from '../expenses/ExpenseBits';
import { Pagination } from '../trips/Pagination';
import { CategoryDonut, Legend, MemberChart, TrendChart } from './ReportCharts';
import { formatMinor, formatPercent } from '../../utils/money';
import { formatExpenseDate, payersLine } from '../../utils/expenses';
import { absMinor, balanceTone } from '../../utils/settlements';
import { GRANULARITIES, TOP_PAGE_SIZE, TOP_SORTS, donutSlices, pointLabel } from '../../utils/reports';

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// --- Summary --------------------------------------------------------------------------------

function StatCard({ icon: Icon, tone, label, value, hint, danger }) {
  return (
    <div className="min-w-0 rounded-3xl bg-white p-4 shadow-soft ring-1 ring-brand-100/70 sm:p-5">
      <dt className="flex items-center gap-2 text-xs font-semibold text-ink-soft">
        <span className={`grid size-7 shrink-0 place-items-center rounded-xl ${tone}`}>
          <Icon className="size-4" aria-hidden="true" />
        </span>
        {label}
      </dt>
      <dd className={`mt-3 text-base font-extrabold tabular-nums [overflow-wrap:anywhere] sm:text-xl xl:text-2xl ${danger ? 'text-rose-700' : 'text-ink'}`}>{value}</dd>
      <dd className="mt-0.5 text-xs text-ink-soft">{hint}</dd>
    </div>
  );
}

function budgetHint(b) {
  if (b.status === 'not_set') return 'No budget set';
  if (b.status === 'zero') return 'The budget is zero';
  if (b.status === 'over') return `Over budget by ${formatMinor(b.over_minor, b.currency)}`;
  return `${formatPercent(b.utilization_bp)} used, whole trip`;
}

export function SummaryCards({ summary: s, budget, currency }) {
  const money = (minor) => formatMinor(minor, currency);
  return (
    <section aria-label="Summary" className="space-y-3">
      <dl className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={ReceiptText} tone="bg-brand-100 text-brand-600" label="Total Expenses" value={money(s.total_expenses_minor)} hint={count(s.expense_count, 'expense')} />
        <StatCard icon={Calculator} tone="bg-sky-100 text-sky-600" label="Average Expense" value={money(s.average_expense_minor)} hint={s.expense_count ? 'per expense' : 'No expenses'} />
        <StatCard icon={Wallet} tone="bg-emerald-100 text-emerald-600" label="Total Members Paid" value={money(s.total_paid_minor)} hint={`by ${count(s.payer_count, 'person', 'people')}`} />
        <StatCard
          icon={PiggyBank}
          tone="bg-orange-100 text-orange-600"
          label="Budget Remaining"
          value={budget.remaining_minor === null ? '—' : money(budget.remaining_minor)}
          hint={budgetHint({ ...budget, currency })}
          danger={budget.status === 'over'}
        />
      </dl>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 rounded-3xl bg-white px-5 py-4 text-sm shadow-soft ring-1 ring-brand-100/70 sm:grid-cols-3">
        {[
          ['Largest expense', s.largest_expense_minor],
          ['Smallest expense', s.smallest_expense_minor],
          ['Allocated to members', s.total_allocated_minor],
        ].map(([label, minor]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 sm:block">
            <dt className="text-xs text-ink-soft">{label}</dt>
            <dd className="font-bold tabular-nums text-ink">{money(minor)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function DataCheckAlert({ check }) {
  if (check.ok) return null;
  return (
    <Alert variant="warning" title="Some numbers need attention">
      <ul className="list-disc space-y-1 pl-5">
        {check.unreconciled_expenses > 0 && (
          <li>
            The saved split of {count(check.unreconciled_expenses, 'expense')} doesn’t match its amount. Open it and use Recalculate on its split.
          </li>
        )}
        {check.other_currency_expenses > 0 && <li>{count(check.other_currency_expenses, 'expense')} in another currency left out.</li>}
        {!check.balances_ok && <li>The trip’s balances don’t add up. The Settlements tab has the details.</li>}
      </ul>
    </Alert>
  );
}

// --- Categories -----------------------------------------------------------------------------

const th = 'px-2 py-2 text-left text-xs font-semibold text-ink-soft first:pl-0 last:pr-0';
const td = 'px-2 py-2.5 align-middle first:pl-0 last:pr-0';
const num = 'text-right tabular-nums whitespace-nowrap';

export function CategorySection({ categories, total, currency }) {
  const slices = donutSlices(categories);
  const most = Math.max(...categories.map((c) => c.total_minor), 1);
  return (
    <Card aria-label="Spending by category">
      <CardHeader icon={ChartPie} title="Spending by category" description="Only categories with expenses." />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <div>
          <CategoryDonut slices={slices} total={total} currency={currency} />
          <Legend className="mt-3 justify-center" items={slices.map((s) => ({ label: s.name, color: s.fill }))} />
        </div>
        <table className="w-full text-sm">
          <caption className="sr-only">Spending by category</caption>
          <thead>
            <tr className="border-b border-brand-100">
              <th scope="col" className={th}>Category</th>
              <th scope="col" className={`${th} hidden text-right sm:table-cell`}>Expenses</th>
              <th scope="col" className={`${th} hidden text-right sm:table-cell`}>Share</th>
              <th scope="col" className={`${th} text-right`}>Total</th>
            </tr>
          </thead>
          <tbody>
            {categories.map((c) => (
              <tr key={c.category.id} className="border-b border-brand-50 last:border-0">
                <th scope="row" className={`${td} w-full text-left font-semibold text-ink`}>
                  <span className="flex items-center gap-2.5">
                    <CategoryIcon category={c.category} size="sm" className="!size-8 !rounded-xl [&_svg]:!size-4" />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words">{c.category.name}</span>
                      <span className="block text-xs font-medium text-ink-soft sm:hidden">
                        {formatPercent(c.percent_bp)} · {count(c.expense_count, 'expense')}
                      </span>
                      <span className="mt-1 block h-2 rounded-r bg-brand-50" aria-hidden="true">
                        <span className="block h-2 min-w-0.5 rounded-r bg-brand-600" style={{ width: `${(c.total_minor / most) * 100}%` }} />
                      </span>
                    </span>
                  </span>
                </th>
                <td className={`${td} ${num} hidden sm:table-cell`}>{c.expense_count}</td>
                <td className={`${td} ${num} hidden text-ink-soft sm:table-cell`}>{formatPercent(c.percent_bp)}</td>
                <td className={`${td} ${num} font-bold text-ink`}>{formatMinor(c.total_minor, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// --- Members --------------------------------------------------------------------------------

export function BalanceText({ member, currency }) {
  const tone = balanceTone(member.status);
  return (
    <span className={`font-semibold ${tone.text}`}>
      {tone.label}
      {member.status !== 'settled' && ` ${formatMinor(absMinor(member.outstanding_minor), currency)}`}
    </span>
  );
}

export function MemberSection({ members, currency, hasExpenses, onInspect }) {
  const money = (minor) => formatMinor(minor, currency);
  return (
    <Card aria-label="Member spending">
      <CardHeader icon={Users} title="Member spending" description="Who handed money over isn’t the same as whose cost it was." />
      {hasExpenses && <MemberChart members={members} currency={currency} />}
      <div className="relative mt-4 overflow-x-auto overscroll-x-contain rounded-2xl ring-1 ring-brand-100" tabIndex={0} role="region" aria-label="Member table, scrolls sideways">
        <table className="w-full min-w-[46rem] text-sm">
          <caption className="sr-only">Member spending</caption>
          <thead>
            <tr className="border-b border-brand-100 bg-brand-50/60">
              {['Member', 'Paid', 'Share', 'Net', 'Payments made', 'Payments received', 'Balance now'].map((h, i) => (
                <th key={h} scope="col" className={`px-3 py-2.5 text-xs font-semibold text-ink-soft ${i ? 'text-right' : 'text-left'}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.user.id} className="border-b border-brand-50 last:border-0">
                <th scope="row" className="px-3 py-2.5 text-left font-semibold text-ink">
                  <button
                    type="button"
                    onClick={() => onInspect(m.user.id)}
                    aria-label={`View ${m.user.full_name}’s report`}
                    className="flex items-center gap-2.5 rounded-xl text-left hover:text-brand-700"
                  >
                    <UserAvatar avatarId={m.user.avatar_id} name={m.user.full_name} size="xs" ring={false} />
                    <span className="min-w-28 max-w-44">
                      <span className="block underline decoration-brand-300 underline-offset-4 break-words">{m.user.full_name}</span>
                      {!m.is_active_member && <span className="block text-xs font-medium text-ink-soft">Left the trip</span>}
                    </span>
                  </button>
                </th>
                <td className={`px-3 py-2.5 ${num}`}>
                  <span className="font-bold text-ink">{money(m.paid_minor)}</span>
                  <span className="block text-xs text-ink-soft">{formatPercent(m.paid_percent_bp)}</span>
                </td>
                <td className={`px-3 py-2.5 ${num}`}>
                  <span className="font-bold text-ink">{money(m.share_minor)}</span>
                  <span className="block text-xs text-ink-soft">{formatPercent(m.share_percent_bp)}</span>
                </td>
                <td className={`px-3 py-2.5 ${num}`}>{`${m.net_minor > 0 ? '+' : ''}${money(m.net_minor)}`}</td>
                <td className={`px-3 py-2.5 ${num}`}>{money(m.settlements_paid_minor)}</td>
                <td className={`px-3 py-2.5 ${num}`}>{money(m.settlements_received_minor)}</td>
                <td className={`px-3 py-2.5 ${num}`}>
                  <BalanceText member={m} currency={currency} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-ink-soft">
        <strong className="text-ink">Paid</strong>: money handed over for expenses. <strong className="text-ink">Share</strong>: the part of the
        expenses that is theirs. <strong className="text-ink">Net</strong>: paid minus share. Payments (confirmed ones only) and{' '}
        <strong className="text-ink">balance</strong> always cover the whole trip, whatever the filters.
      </p>
    </Card>
  );
}

// --- Trends ---------------------------------------------------------------------------------

export function TrendSection({ trend, currency, onGranularity }) {
  return (
    <Card aria-label="Spending over time">
      <CardHeader
        icon={TrendingUp}
        title="Spending over time"
        description="By the date of each expense."
        action={
          <div role="group" aria-label="Group by" className="inline-flex rounded-full bg-brand-50 p-1 ring-1 ring-brand-100">
            {Object.entries(GRANULARITIES).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={trend.granularity === value}
                disabled={!trend.available.includes(value)}
                title={trend.available.includes(value) ? undefined : 'Doesn’t suit the dates shown'}
                onClick={() => onGranularity(value)}
                className={`rounded-full px-3 py-1.5 pointer-coarse:min-h-10 text-xs font-semibold transition disabled:opacity-40 ${
                  trend.granularity === value ? 'bg-white text-brand-700 shadow-soft' : 'text-ink-soft hover:text-brand-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />
      <TrendChart trend={trend} currency={currency} />
      <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
        <div>
          <dt className="text-xs text-ink-soft">Average per {trend.granularity}</dt>
          <dd className="font-bold tabular-nums">{formatMinor(trend.average_per_period_minor, currency)}</dd>
        </div>
        {trend.highest && (
          <div>
            <dt className="text-xs text-ink-soft">Highest {trend.granularity}</dt>
            <dd className="font-bold tabular-nums">
              {formatMinor(trend.highest.total_minor, currency)}{' '}
              <span className="font-medium text-ink-soft">({pointLabel(trend.highest, trend.granularity, { long: true })})</span>
            </dd>
          </div>
        )}
      </dl>
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-semibold text-brand-700">Show as a table</summary>
        <table className="mt-2 w-full">
          <caption className="sr-only">Spending per {trend.granularity}</caption>
          <thead>
            <tr className="border-b border-brand-100">
              <th scope="col" className={th}>{GRANULARITIES[trend.granularity]}</th>
              <th scope="col" className={`${th} text-right`}>Expenses</th>
              <th scope="col" className={`${th} text-right`}>Total</th>
            </tr>
          </thead>
          <tbody>
            {trend.points
              .filter((p) => p.expense_count)
              .map((p) => (
                <tr key={p.start} className="border-b border-brand-50 last:border-0">
                  <th scope="row" className={`${td} text-left font-medium`}>
                    {pointLabel(p, trend.granularity, { long: true })}
                    {p.is_high && <span className="ml-2 rounded-full bg-orange-50 px-2 py-0.5 text-xs font-semibold text-orange-800 ring-1 ring-orange-200">High</span>}
                  </th>
                  <td className={`${td} ${num}`}>{p.expense_count}</td>
                  <td className={`${td} ${num} font-bold`}>{formatMinor(p.total_minor, currency)}</td>
                </tr>
              ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-ink-soft">Periods without expenses aren’t listed.</p>
      </details>
    </Card>
  );
}

// --- Budget ---------------------------------------------------------------------------------

export function BudgetSection({ budget: b, currency, filtered, editUrl }) {
  const money = (minor) => formatMinor(minor, currency);
  const used = b.utilization_bp ?? (b.status === 'zero' && b.actual_minor > 0 ? 10_000 : 0);
  const over = b.status === 'over' || (b.status === 'zero' && b.actual_minor > 0);
  const largest = Math.max(b.budget_minor ?? 0, b.actual_minor, 1);
  return (
    <Card aria-label="Budget and actual spending">
      <CardHeader icon={Target} title="Budget and actual spending" description="Always the whole trip, whatever the filters." />
      {b.status === 'not_set' ? (
        <p className="text-sm text-ink-soft">
          This trip has no budget yet. {money(b.actual_minor)} spent so far.{' '}
          {editUrl && (
            <Link to={editUrl} className="font-semibold text-brand-700 underline underline-offset-4">
              Set a budget
            </Link>
          )}
        </p>
      ) : (
        <>
          {over && (
            <Alert variant="error" title={`Over budget by ${money(b.over_minor)}`} className="mb-4">
              {b.utilization_bp !== null && <p>{formatPercent(b.utilization_bp)} of the budget has been spent.</p>}
            </Alert>
          )}
          {b.status === 'exact' && (
            <Alert variant="warning" title="The budget is fully used" className="mb-4">
              <p>Anything more puts this trip over budget.</p>
            </Alert>
          )}
          <dl className="space-y-3">
            {[
              ['Budget', b.budget_minor, 'bg-brand-200'],
              ['Actual spending', b.actual_minor, over ? 'bg-rose-600' : 'bg-brand-600'],
            ].map(([label, minor, bar]) => (
              <div key={label}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <dt className="text-ink-soft">{label}</dt>
                  <dd className="font-bold tabular-nums text-ink">{money(minor)}</dd>
                </div>
                <div className="mt-1 h-3 rounded-r bg-brand-50" aria-hidden="true">
                  <div className={`h-3 rounded-r ${bar}`} style={{ width: `${(minor / largest) * 100}%` }} />
                </div>
              </div>
            ))}
            <div className="flex items-baseline justify-between gap-3 border-t border-brand-100 pt-3 text-sm">
              <dt className="text-ink-soft">{over ? 'Over budget by' : 'Remaining'}</dt>
              <dd className={`font-bold tabular-nums ${over ? 'text-rose-700' : 'text-ink'}`}>{money(over ? b.over_minor : b.remaining_minor)}</dd>
            </div>
            {b.utilization_bp !== null && (
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <dt className="text-ink-soft">Used</dt>
                <dd className="font-bold tabular-nums">{formatPercent(used)}</dd>
              </div>
            )}
          </dl>
          {b.status === 'zero' && <p className="mt-3 text-xs text-ink-soft">The budget is zero, so there’s no percentage to show.</p>}
          {filtered && <p className="mt-3 text-xs text-ink-soft">Your filters select {money(b.selected_minor)} of this spending.</p>}
        </>
      )}
    </Card>
  );
}

// --- Largest expenses -----------------------------------------------------------------------

export function TopExpensesSection({ report, tripId, currency, sort, onSort, onPage }) {
  const { data, status, error, reload } = report;
  return (
    <Card aria-label="Largest expenses">
      <CardHeader
        icon={ChartColumn}
        title="Largest expenses"
        action={<Select label="Sort expenses" hideLabel options={TOP_SORTS} value={sort} onChange={(e) => onSort(e.target.value)} className="w-44" />}
      />
      {!data && status === 'failed' ? (
        <Alert variant="error" title="We couldn’t load these expenses">
          <p>{error?.message}</p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={reload}>
            Try again
          </Button>
        </Alert>
      ) : !data ? (
        <div className="tz-delayed" role="status" aria-label="Loading expenses">
          <ExpenseRowsSkeleton rows={3} />
        </div>
      ) : data.items.length === 0 ? (
        <p className="text-sm text-ink-soft">No expenses here any more.</p>
      ) : (
        <div className={status === 'loading' ? 'opacity-60 transition-opacity' : ''}>
          <ol className="divide-y divide-brand-50" aria-label="Expenses">
            {data.items.map((e) => (
              <li key={e.id}>
                <Link
                  to={`/trips/${tripId}/expenses/${e.id}`}
                  className="group flex items-start gap-3 rounded-2xl py-3 transition hover:bg-brand-50/60 sm:-mx-2 sm:px-2"
                >
                  <CategoryIcon category={e.category} size="sm" />
                  <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold text-ink [overflow-wrap:anywhere] group-hover:text-brand-700">{e.title}</span>
                    <span className="block text-xs text-ink-soft [overflow-wrap:anywhere]">
                      {e.category.name} · {formatExpenseDate(e.expense_date)} · Paid by {payersLine(e.payers)} ·{' '}
                      {count(e.participants.length, 'person', 'people')}
                    </span>
                  </span>
                  <span className="shrink-0 font-extrabold tabular-nums text-ink">{formatMinor(e.amount_minor, currency)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
          <div className="mt-4">
            <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={TOP_PAGE_SIZE} onChange={onPage} />
          </div>
        </div>
      )}
    </Card>
  );
}

export function StaleWarning({ message, onRetry }) {
  return (
    <Alert variant="warning" title="Couldn’t refresh">
      <p>{message} These numbers may be out of date.</p>
      <Button variant="secondary" size="sm" icon={AlertTriangle} className="mt-3" onClick={onRetry}>
        Try again
      </Button>
    </Alert>
  );
}
