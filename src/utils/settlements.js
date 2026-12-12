import { formatMinor } from './money';

export const SETTLEMENT_PERMISSIONS = {
  view: 'balance:view',
  participate: 'settlement:participate',
  manage: 'settlement:manage',
};

export const PAYMENT_METHODS = [
  { value: 'upi', label: 'UPI' },
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'other', label: 'Other' },
];
export const methodLabel = (value) => PAYMENT_METHODS.find((m) => m.value === value)?.label ?? value;

/** Status chips: text + colour + icon name (never colour alone). */
export const SETTLEMENT_STATUS = {
  pending: { label: 'Awaiting confirmation', badge: 'bg-amber-50 text-amber-800 ring-amber-200' },
  confirmed: { label: 'Confirmed', badge: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  rejected: { label: 'Rejected', badge: 'bg-rose-50 text-rose-700 ring-rose-200' },
  cancelled: { label: 'Cancelled', badge: 'bg-slate-100 text-slate-700 ring-slate-200' },
  reversed: { label: 'Reversed', badge: 'bg-slate-100 text-slate-700 ring-slate-200' },
};

export const STATUS_FILTERS = [
  { value: '', label: 'Any status' },
  { value: 'pending', label: 'Awaiting confirmation' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'reversed', label: 'Reversed' },
];

export const SETTLEMENT_SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'amount_desc', label: 'Highest amount' },
  { value: 'amount_asc', label: 'Lowest amount' },
];

export const HISTORY_PAGE_SIZE = 10;
export const POLL_INTERVAL_MS = 30_000;

/** Balance status shown on member cards. `adjusted` comes from the server. */
export function balanceTone(status) {
  if (status === 'owes') return { label: 'Owes', text: 'text-rose-700', chip: 'bg-rose-50 text-rose-700 ring-rose-200', sign: '−' };
  if (status === 'gets_back') return { label: 'Gets back', text: 'text-emerald-700', chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200', sign: '+' };
  return { label: 'Settled', text: 'text-ink-soft', chip: 'bg-slate-100 text-slate-700 ring-slate-200', sign: '' };
}

/** Absolute amount for display (integer arithmetic only). */
export const absMinor = (minor) => (minor < 0 ? -minor : minor);

/** A UI hint of the most that can be recorded between two people. The server re-checks it. */
export function outstandingBetween(balances, payerId, receiverId) {
  const rows = Object.fromEntries((balances?.members ?? []).map((m) => [m.user.id, m]));
  const payer = rows[payerId];
  const receiver = rows[receiverId];
  if (!payer || !receiver) return 0;
  const owes = Math.max(0, -payer.adjusted_minor) - payer.pending_outgoing_minor;
  const owed = Math.max(0, receiver.adjusted_minor) - receiver.pending_incoming_minor;
  return Math.max(0, Math.min(owes, owed));
}

/** One readable line per settlement activity entry. */
export function describeSettlementEvent(entry) {
  const actor = entry.actor?.full_name ?? 'Someone';
  const target = entry.target?.full_name ?? 'a member';
  const d = entry.details ?? {};
  const amount = formatMinor(d.amount_minor, d.currency ?? 'INR');
  switch (entry.action) {
    case 'settlement_reported':
      return `${actor} reported paying ${target} ${amount}`;
    case 'settlement_recorded':
      return `${actor} recorded receiving ${amount} from ${target}`;
    case 'settlement_confirmed':
      return `${actor} confirmed receiving ${amount} from ${target}`;
    case 'settlement_rejected':
      return `${actor} rejected a payment of ${amount} from ${target}`;
    case 'settlement_cancelled':
      return `${actor} cancelled a reported payment of ${amount}`;
    case 'settlement_reversed':
      return `${actor} reversed a confirmed payment of ${amount} from ${target}`;
    default:
      return null;
  }
}

export function formatTime(iso) {
  if (!iso) return '';
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
}

export function formatDateTime(iso) {
  if (!iso) return '';
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(
    new Date(iso),
  );
}
