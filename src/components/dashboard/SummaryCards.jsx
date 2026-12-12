import { Link } from 'react-router';
import { ArrowDownLeft, ArrowUpRight, HandCoins, Luggage, Plane, ReceiptText } from 'lucide-react';
import { StatTilesSkeleton } from '../skeletons';
import { SkeletonGroup } from '../ui/Skeleton';
import { formatMinor } from '../../utils/money';

/** One line per currency: amounts of different currencies are never added together. */
function Amounts({ finances, field }) {
  if (!finances.length) return '—';
  return finances.map((f) => (
    <span key={f.currency} className="block">
      {formatMinor(f[field], f.currency)}
    </span>
  ));
}

function StatCard({ to, icon: Icon, label, hint, tone, children }) {
  const Tag = to.startsWith('#') ? 'a' : Link;
  return (
    <Tag
      {...(Tag === 'a' ? { href: to } : { to })}
      className="flex min-w-0 flex-col rounded-3xl bg-white p-3.5 shadow-soft ring-1 ring-brand-100/70 transition hover:-translate-y-0.5 hover:shadow-lg sm:p-4"
    >
      <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tone}`}>
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="mt-3 text-xs font-semibold text-ink-soft">{label}</span>
      <span className="mt-0.5 block text-lg font-extrabold tabular-nums text-ink [overflow-wrap:anywhere]">{children}</span>
      <span className="mt-0.5 block text-xs text-ink-soft">{hint}</span>
    </Tag>
  );
}

const GRID = 'grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6';

export function SummaryCards({ summary }) {
  if (!summary) {
    return (
      <SkeletonGroup label="Loading your overview…">
        <StatTilesSkeleton count={6} className={GRID} />
      </SkeletonGroup>
    );
  }
  const { trips, finances, pending_settlements: pending } = summary;
  return (
    <section aria-label="Overview" className={GRID}>
      <StatCard to="/trips" icon={Luggage} tone="bg-brand-100 text-brand-700" label="Total trips" hint={trips.archived ? `plus ${trips.archived} archived` : 'You’re a member of'}>
        {trips.total}
      </StatCard>
      <StatCard to="/trips?status=active" icon={Plane} tone="bg-sky-100 text-sky-700" label="Active trips" hint={`${trips.upcoming} upcoming`}>
        {trips.active}
      </StatCard>
      <StatCard to="#finances" icon={ReceiptText} tone="bg-pop-peach text-orange-700" label="Total expenses" hint="By everyone on your trips">
        <Amounts finances={finances} field="total_expenses_minor" />
      </StatCard>
      <StatCard to="#finances" icon={ArrowUpRight} tone="bg-rose-100 text-rose-700" label="You owe" hint="To other members">
        <Amounts finances={finances} field="you_owe_minor" />
      </StatCard>
      <StatCard to="#finances" icon={ArrowDownLeft} tone="bg-emerald-100 text-emerald-700" label="You’re owed" hint="By other members">
        <Amounts finances={finances} field="youre_owed_minor" />
      </StatCard>
      <StatCard
        to="#pending"
        icon={HandCoins}
        tone="bg-amber-100 text-amber-700"
        label="Pending settlements"
        hint={pending.to_confirm ? `${pending.to_confirm} for you to confirm` : 'Awaiting confirmation'}
      >
        {pending.total}
      </StatCard>
    </section>
  );
}
