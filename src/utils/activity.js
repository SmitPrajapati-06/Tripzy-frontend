import { HandCoins, Luggage, ReceiptText, ShieldCheck, Users } from 'lucide-react';
import { getAvatar } from './avatars';
import { getCover } from './covers';
import { SPLIT_TYPES, formatExpenseDate, splitValueText } from './expenses';
import { ROLES } from './members';
import { formatMinor } from './money';
import { methodLabel } from './settlements';

/** Text + icon + colour (never colour alone). */
export const ACTIVITY_CATEGORIES = {
  trip: { label: 'Trip', plural: 'Trips', icon: Luggage, badge: 'bg-brand-100 text-brand-700' },
  member: { label: 'Members', plural: 'Members', icon: Users, badge: 'bg-pink-100 text-pink-700' },
  expense: { label: 'Expenses', plural: 'Expenses', icon: ReceiptText, badge: 'bg-orange-100 text-orange-700' },
  settlement: { label: 'Settlements', plural: 'Settlements', icon: HandCoins, badge: 'bg-emerald-100 text-emerald-700' },
  account: { label: 'Account', plural: 'Account', icon: ShieldCheck, badge: 'bg-amber-100 text-amber-800' },
};

/** Action types by category, for the filter. Mirrors the server's ActivityAction. */
export const ACTIVITY_ACTIONS = {
  trip: {
    trip_created: 'Trip created',
    trip_updated: 'Trip edited',
    trip_completed: 'Trip completed',
    trip_reopened: 'Trip reopened',
    trip_archived: 'Trip archived',
    trip_restored: 'Trip restored',
    trip_deleted: 'Trip deleted',
  },
  member: {
    member_invited: 'Invitation sent',
    invitation_resent: 'Invitation sent again',
    invitation_revoked: 'Invitation revoked',
    invitation_accepted: 'Invitation accepted',
    invitation_declined: 'Invitation declined',
    invitation_expired: 'Invitation expired',
    invitation_link_created: 'Link created',
    invitation_link_regenerated: 'Link replaced',
    invitation_link_revoked: 'Link revoked',
    member_joined_via_link: 'Joined through a link',
    member_role_changed: 'Role changed',
    member_removed: 'Member removed',
    member_left: 'Member left',
  },
  expense: {
    expense_created: 'Expense added',
    expense_updated: 'Expense edited',
    expense_deleted: 'Expense deleted',
    expense_split_recalculated: 'Split recalculated',
  },
  settlement: {
    settlement_reported: 'Payment reported',
    settlement_recorded: 'Payment recorded',
    settlement_confirmed: 'Payment confirmed',
    settlement_rejected: 'Payment rejected',
    settlement_cancelled: 'Payment cancelled',
    settlement_reversed: 'Payment reversed',
  },
  account: {
    account_created: 'Account created',
    account_email_verified: 'Email verified',
    account_email_changed: 'Email changed',
    account_profile_updated: 'Name changed',
    account_avatar_changed: 'Avatar changed',
    account_password_changed: 'Password changed',
    account_password_reset: 'Password reset',
    account_session_revoked: 'Session ended for safety',
  },
};

const SYSTEM_ACTIONS = ['invitation_expired', 'account_session_revoked'];

/** Who did it, for the start of the sentence. */
export function actorName(entry, myId) {
  if (entry.actor) return entry.actor.id === myId ? 'You' : entry.actor.full_name;
  return SYSTEM_ACTIONS.includes(entry.action) ? 'Tripzy' : 'Someone';
}

// --- Changes ----------------------------------------------------------------------------------

const STATUS = {
  upcoming: 'Upcoming', active: 'Active', completed: 'Completed', archived: 'Archived',
  pending: 'Awaiting confirmation', confirmed: 'Confirmed', rejected: 'Rejected', cancelled: 'Cancelled', reversed: 'Reversed',
};
const money = (v, entry) => formatMinor(v, entry.currency ?? 'INR');
const day = (v) => formatExpenseDate(v);
const amounts = (people, entry) => people.map((p) => `${p.name ?? 'Former member'} ${money(p.amount_minor, entry)}`).join(', ');
const participants = (people, entry) =>
  people
    .map((p) => {
      const value = splitValueText(p.split_type, p.split_value, entry.currency ?? 'INR');
      return `${p.name ?? 'Former member'}${value ? ` (${value})` : ''}`;
    })
    .join(', ');
const role = (v) => (v === 'none' ? 'No access' : (ROLES[v]?.label ?? v));

const FIELDS = {
  name: ['Name'],
  destination: ['Destination'],
  title: ['Title'],
  cover_id: ['Cover', (v) => getCover(v)?.name ?? v],
  start_date: ['Start date', day],
  end_date: ['End date', day],
  estimated_budget_minor: ['Budget', money],
  currency: ['Currency'],
  status: ['Status', (v) => STATUS[v] ?? v],
  role: ['Role', role],
  access: ['Access', role],
  amount_minor: ['Amount', money],
  category: ['Category'],
  expense_date: ['Date', day],
  expense_time: ['Time'],
  payers: ['Paid by', amounts],
  participants: ['Split between', participants],
  split_type: ['Split', (v) => SPLIT_TYPES[v]?.short ?? v],
  shares: ['Each share', amounts],
  payment_method: ['Method', methodLabel],
  full_name: ['Name'],
  avatar_id: ['Avatar', (v) => getAvatar(v)?.name ?? v],
};

/** The server's changes as text: [{ field, label, from, to }]; null where there was nothing. */
export function activityChanges(entry) {
  return entry.changes.map(({ field, old, new: next }) => {
    const [label, format] = FIELDS[field] ?? [field === 'description' ? (entry.category === 'expense' ? 'Notes' : 'Description') : field.replaceAll('_', ' ')];
    const text = (value) => {
      if (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)) return null;
      return format ? format(value, entry) : String(value);
    };
    return { field, label, from: text(old), to: text(next) };
  });
}

/** Edits are worth showing in the list; everything a new expense started with isn't. */
const INLINE = ['trip_updated', 'expense_updated', 'member_role_changed', 'account_profile_updated'];
export const inlineChanges = (entry) => (INLINE.includes(entry.action) ? activityChanges(entry) : []);

// --- Days -------------------------------------------------------------------------------------------

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

export function dayLabel(date, now = new Date()) {
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

/** Entries grouped by the reader's calendar day, keeping the server's order. */
export function groupByDay(entries, now = new Date()) {
  const groups = [];
  entries.forEach((entry) => {
    const date = new Date(entry.created_at);
    const key = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
    if (groups.at(-1)?.key !== key) groups.push({ key, label: dayLabel(date, now), items: [] });
    groups.at(-1).items.push(entry);
  });
  return groups;
}

export const ENTITY_LINKS = { trip: 'View trip', member: 'View members', expense: 'View expense', settlement: 'View settlements', account: 'View profile' };
