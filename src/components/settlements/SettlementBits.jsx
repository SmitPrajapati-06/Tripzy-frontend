import { MemberBalanceCardsSkeleton, StatTilesSkeleton } from '../skeletons';
import { ArrowRight, Ban, CheckCircle2, Clock3, HandCoins, Scale, Undo2, Users, Wallet, XCircle } from 'lucide-react';
import { UserAvatar } from '../avatar/UserAvatar';
import { RoleBadge } from '../members/RoleBadge';
import { Button } from '../ui/Button';
import { formatMinor } from '../../utils/money';
import { SETTLEMENT_STATUS, absMinor, balanceTone, formatDateTime, methodLabel } from '../../utils/settlements';

const STATUS_ICONS = { pending: Clock3, confirmed: CheckCircle2, rejected: XCircle, cancelled: Ban, reversed: Undo2 };

export function SettlementStatusChip({ status }) {
  const config = SETTLEMENT_STATUS[status] ?? SETTLEMENT_STATUS.pending;
  const Icon = STATUS_ICONS[status] ?? Clock3;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${config.badge}`}>
      <Icon className="size-3.5" aria-hidden="true" />
      {config.label}
    </span>
  );
}

/** "Owes ₹366.67" / "Gets back ₹166.67" / "Settled": text + colour + sign, never colour alone. */
export function BalanceChip({ status, amountMinor, currency }) {
  const tone = balanceTone(status);
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${tone.chip}`}>
      {tone.label}
      {status !== 'settled' && <span className="tabular-nums">{formatMinor(absMinor(amountMinor), currency)}</span>}
    </span>
  );
}

function Tile({ icon: Icon, tone, label, value, hint }) {
  return (
    <div className="min-w-0 rounded-3xl bg-white p-4 shadow-soft ring-1 ring-brand-100/70 sm:p-5">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">
        <span className={`grid size-7 shrink-0 place-items-center rounded-xl ${tone}`}>
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <span className="leading-tight">{label}</span>
      </div>
      <p className="mt-3 truncate text-xl font-extrabold tabular-nums text-ink sm:text-2xl" title={typeof value === 'string' ? value : undefined}>
        {value}
      </p>
      {hint && <p className="mt-0.5 text-xs text-ink-soft">{hint}</p>}
    </div>
  );
}

export function BalanceSummaryTiles({ balances }) {
  const { summary, currency, my_balance: me } = balances;
  const myTone = me ? balanceTone(me.status) : null;
  return (
    <section aria-label="Balance summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Tile
        icon={Scale}
        tone="bg-brand-100 text-brand-600"
        label="Your balance"
        value={me ? (me.status === 'settled' ? 'Settled' : formatMinor(absMinor(me.adjusted_minor), currency)) : '—'}
        hint={me ? (me.status === 'settled' ? 'Nothing to pay or receive' : me.status === 'owes' ? 'You owe' : 'You get back') : 'Not part of any expense'}
      />
      <Tile
        icon={HandCoins}
        tone="bg-rose-100 text-rose-600"
        label="Still to settle"
        value={formatMinor(summary.outstanding_minor, currency)}
        hint={summary.all_settled ? 'Everyone is settled' : `${summary.people_count - summary.members_settled} of ${summary.people_count} not settled`}
      />
      <Tile
        icon={CheckCircle2}
        tone="bg-emerald-100 text-emerald-600"
        label="Settled so far"
        value={formatMinor(summary.confirmed_settled_minor, currency)}
        hint={`${summary.confirmed_settlement_count} confirmed ${summary.confirmed_settlement_count === 1 ? 'payment' : 'payments'}`}
      />
      <Tile
        icon={Clock3}
        tone="bg-amber-100 text-amber-600"
        label="Awaiting confirmation"
        value={formatMinor(summary.pending_minor, currency)}
        hint={`${summary.pending_count} pending ${summary.pending_count === 1 ? 'payment' : 'payments'}`}
      />
      {myTone && <span className="sr-only">Your status: {myTone.label}</span>}
    </section>
  );
}

export function SummarySkeleton() {
  return (
    <div className="tz-delayed" role="status" aria-busy="true" aria-label="Loading balances">
      <StatTilesSkeleton />
    </div>
  );
}

function Figure({ label, value, className = '' }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft">{label}</dt>
      <dd className={`mt-0.5 truncate text-sm font-bold tabular-nums text-ink ${className}`} title={value}>
        {value}
      </dd>
    </div>
  );
}

export function MemberBalanceCard({ member, currency, isMe }) {
  const tone = balanceTone(member.status);
  const money = (v) => formatMinor(v, currency);
  const settledNet = member.settlements_paid_minor - member.settlements_received_minor;
  const pending = member.pending_outgoing_minor + member.pending_incoming_minor;
  return (
    <li
      className={`flex min-w-0 flex-col rounded-3xl bg-white p-4 shadow-soft ring-1 sm:p-5 ${isMe ? 'ring-brand-300' : 'ring-brand-100/70'}`}
      data-testid={`balance-${member.user.id}`}
      aria-label={`${member.user.full_name}: ${tone.label}${member.status === 'settled' ? '' : ` ${money(absMinor(member.adjusted_minor))}`}`}
    >
      <div className="flex items-start gap-3">
        <UserAvatar avatarId={member.user.avatar_id} name={member.user.full_name} size="sm" ring={false} />
        <div className="min-w-0 flex-1">
          <p className="font-bold text-ink [overflow-wrap:anywhere]">
            {member.user.full_name}
            {isMe && <span className="ml-1.5 text-xs font-semibold text-brand-600">(you)</span>}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {member.role ? (
              <RoleBadge role={member.role} className="!px-2 !py-0.5" />
            ) : (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600 ring-1 ring-slate-200">Left the trip</span>
            )}
          </div>
        </div>
      </div>
      <p className={`mt-4 text-2xl font-extrabold tabular-nums ${tone.text}`}>
        {member.status === 'settled' ? 'Settled' : `${tone.sign}${money(absMinor(member.adjusted_minor))}`}
      </p>
      <p className={`text-xs font-semibold ${tone.text}`}>
        {member.status === 'owes' ? 'Owes' : member.status === 'gets_back' ? 'Gets back' : 'Nothing to pay or receive'}
      </p>
      <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-brand-100 pt-3">
        <Figure label="Paid" value={money(member.paid_minor)} />
        <Figure label="Share" value={money(member.share_minor)} />
        <Figure label="Net" value={money(member.expense_net_minor)} />
      </dl>
      {(settledNet !== 0 || member.settlements_paid_minor > 0 || pending > 0) && (
        <p className="mt-2 text-xs text-ink-soft">
          {member.settlements_paid_minor > 0 && <>Paid back {money(member.settlements_paid_minor)}. </>}
          {member.settlements_received_minor > 0 && <>Received {money(member.settlements_received_minor)}. </>}
          {pending > 0 && <span className="font-semibold text-amber-700">{money(pending)} awaiting confirmation.</span>}
        </p>
      )}
    </li>
  );
}

export function MemberBalanceSkeleton() {
  return (
    <div className="tz-delayed">
      <MemberBalanceCardsSkeleton />
    </div>
  );
}

function Person({ user, label }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <UserAvatar avatarId={user.avatar_id} name={user.full_name} size="xs" ring={false} />
      <span className="min-w-0 font-semibold text-ink [overflow-wrap:anywhere]">{label ?? user.full_name}</span>
    </span>
  );
}

export function SuggestionItem({ item, currency, meId, canRecord, onRecord }) {
  const youPay = item.payer.id === meId;
  const youReceive = item.receiver.id === meId;
  const remaining = item.remaining_minor;
  const actionable = canRecord && (youPay || youReceive) && remaining > 0;
  return (
    <li className="flex flex-col gap-3 rounded-3xl bg-white p-4 shadow-soft ring-1 ring-brand-100/70 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
        <Person user={item.payer} label={youPay ? 'You' : undefined} />
        <span className="flex items-center gap-1 text-sm text-ink-soft">
          pay{youPay ? '' : 's'} <ArrowRight className="size-4" aria-hidden="true" />
        </span>
        <Person user={item.receiver} label={youReceive ? 'you' : undefined} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
        <div className="text-right">
          <p className="text-lg font-extrabold tabular-nums text-ink">{formatMinor(item.amount_minor, currency)}</p>
          {item.pending_minor > 0 && (
            <p className="text-xs font-semibold text-amber-700">
              {item.status === 'awaiting_confirmation'
                ? 'Reported, awaiting confirmation'
                : `${formatMinor(item.pending_minor, currency)} reported, ${formatMinor(remaining, currency)} left`}
            </p>
          )}
        </div>
        {actionable && (
          <Button size="sm" icon={Wallet} onClick={() => onRecord(item)}>
            {youPay ? 'Record payment' : 'Record received'}
          </Button>
        )}
      </div>
    </li>
  );
}

/** One settlement: who → whom, amount, status and the actions the server allows. */
export function SettlementRow({ s, meId, busy, onAction }) {
  const you = (user) => (user.id === meId ? 'You' : user.full_name);
  const detail = [methodLabel(s.payment_method), s.reference ? `Ref ${s.reference}` : null].filter(Boolean).join(' · ');
  const when = formatDateTime(s.created_at);
  return (
    <li className="rounded-3xl bg-white p-4 shadow-soft ring-1 ring-brand-100/70" data-testid={`settlement-${s.id}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-x-1.5 font-semibold text-ink">
            <span className="[overflow-wrap:anywhere]">{you(s.payer)}</span>
            <ArrowRight className="size-4 shrink-0 text-ink-soft" aria-label="paid" />
            <span className="[overflow-wrap:anywhere]">{s.receiver.id === meId ? 'you' : s.receiver.full_name}</span>
          </p>
          <p className="text-xs text-ink-soft">
            {detail} · {s.recorded_by_receiver ? 'recorded by the receiver' : 'reported by the payer'} · {when}
          </p>
          {s.note && <p className="text-sm text-ink-soft [overflow-wrap:anywhere]">“{s.note}”</p>}
          {s.rejection_reason && (
            <p className="text-sm text-rose-700 [overflow-wrap:anywhere]">
              Rejected by {you(s.rejected_by)}: {s.rejection_reason}
            </p>
          )}
          {s.cancelled_by && (
            <p className="text-sm text-ink-soft [overflow-wrap:anywhere]">
              {s.display_status === 'reversed' ? 'Reversed' : 'Cancelled'} by {you(s.cancelled_by)}
              {s.cancellation_reason ? `: ${s.cancellation_reason}` : ''}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-row items-center justify-between gap-2 sm:flex-col sm:items-end">
          <p className="text-lg font-extrabold tabular-nums text-ink">{formatMinor(s.amount_minor, s.currency)}</p>
          <SettlementStatusChip status={s.display_status} />
        </div>
      </div>
      {(s.can_confirm || s.can_reject || s.can_cancel || s.can_reverse) && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-brand-100 pt-3">
          {s.can_confirm && (
            <Button size="sm" icon={CheckCircle2} loading={busy === 'confirm'} loadingText="Confirming…" disabled={Boolean(busy)} onClick={() => onAction('confirm', s)}>
              Confirm received
            </Button>
          )}
          {s.can_reject && (
            <Button size="sm" variant="danger" icon={XCircle} disabled={Boolean(busy)} onClick={() => onAction('reject', s)}>
              Reject
            </Button>
          )}
          {s.can_cancel && (
            <Button size="sm" variant="secondary" icon={Ban} disabled={Boolean(busy)} onClick={() => onAction('cancel', s)}>
              Cancel payment
            </Button>
          )}
          {s.can_reverse && (
            <Button size="sm" variant="secondary" icon={Undo2} disabled={Boolean(busy)} onClick={() => onAction('reverse', s)}>
              Reverse
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

export function PeopleCount({ count }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm text-ink-soft">
      <Users className="size-4" aria-hidden="true" /> {count} {count === 1 ? 'person' : 'people'}
    </span>
  );
}
