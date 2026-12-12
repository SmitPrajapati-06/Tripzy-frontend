import {
  BedDouble,
  Bus,
  Clapperboard,
  Fuel,
  HeartPulse,
  Mountain,
  Plane,
  PlugZap,
  ReceiptText,
  ShoppingBag,
  ShoppingCart,
  Utensils,
} from 'lucide-react';
import { formatMinor, formatPercent } from './money';

/*
 * Category icons: the server stores only an identifier (e.g. "utensils"); this
 * map turns it into an icon from our own library. Unknown ids fall back to a
 * receipt, so a new server category never breaks the UI.
 */
export const CATEGORY_ICONS = {
  utensils: Utensils,
  'bed-double': BedDouble,
  bus: Bus,
  plane: Plane,
  'shopping-bag': ShoppingBag,
  'shopping-cart': ShoppingCart,
  clapperboard: Clapperboard,
  mountain: Mountain,
  fuel: Fuel,
  'heart-pulse': HeartPulse,
  'plug-zap': PlugZap,
  'receipt-text': ReceiptText,
};

/** Tailwind colour pairs per category id (decorative only). */
export const CATEGORY_TONES = {
  food_dining: 'bg-orange-100 text-orange-600',
  accommodation: 'bg-indigo-100 text-indigo-600',
  transportation: 'bg-sky-100 text-sky-600',
  flights_tickets: 'bg-cyan-100 text-cyan-700',
  shopping: 'bg-pink-100 text-pink-600',
  groceries: 'bg-lime-100 text-lime-700',
  entertainment: 'bg-fuchsia-100 text-fuchsia-600',
  activities: 'bg-emerald-100 text-emerald-600',
  fuel: 'bg-amber-100 text-amber-700',
  medical: 'bg-rose-100 text-rose-600',
  utilities: 'bg-teal-100 text-teal-700',
  other: 'bg-brand-100 text-brand-600',
};

export const categoryIcon = (category) => CATEGORY_ICONS[category?.icon] ?? ReceiptText;
export const categoryTone = (category) => CATEGORY_TONES[category?.id] ?? CATEGORY_TONES.other;

export const SPLIT_TYPES = {
  equal: { label: 'Equally', short: 'Equal split', hint: 'Everyone selected shares the cost equally.' },
  exact: { label: 'Custom amounts', short: 'Custom amounts', hint: 'Enter how much of the total each person is responsible for.' },
  percentage: { label: 'Percentages', short: 'Percentages', hint: 'Enter each person’s percentage. They must add up to 100%.' },
  shares: { label: 'Shares', short: 'Shares', hint: 'Give each person a number of shares, e.g. 2 for a couple.' },
};

export const EXPENSE_SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'amount_desc', label: 'Highest amount' },
  { value: 'amount_asc', label: 'Lowest amount' },
  { value: 'updated', label: 'Recently updated' },
];

export const EXPENSE_PERMISSIONS = {
  view: 'expense:view',
  add: 'expense:add',
  manageOwn: 'expense:manage_own',
  manageAll: 'expense:manage_all',
};

export const PAGE_SIZE = 20;

/** "2030-03-10" + "20:45:00" -> localised text, without any timezone shift. */
export function formatExpenseDate(isoDate, time, { weekday = false } = {}) {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  const [hh = 0, mm = 0] = (time ?? '').split(':').map(Number);
  const local = new Date(y, m - 1, d, hh, mm);
  const datePart = new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(weekday ? { weekday: 'short' } : {}),
  }).format(local);
  if (!time) return datePart;
  const timePart = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(local);
  return `${datePart}, ${timePart}`;
}

/** Short "paid by" line: "Asha", "Asha & Bina", "Asha + 2 others". */
export function payersLine(payers = []) {
  const names = payers.map((p) => p.user.full_name.split(/\s+/)[0]);
  if (names.length <= 1) return names[0] ?? '—';
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names[0]} + ${names.length - 1} others`;
}

export function splitValueText(splitType, value, currency) {
  if (value === null || value === undefined) return null;
  if (splitType === 'exact') return formatMinor(value, currency);
  if (splitType === 'percentage') return formatPercent(value);
  if (splitType === 'shares') return `${value} ${value === 1 ? 'share' : 'shares'}`;
  return null;
}

const FIELD_LABELS = {
  title: 'title',
  description: 'notes',
  amount_minor: 'amount',
  category: 'category',
  expense_date: 'date',
  expense_time: 'time',
  split_type: 'split',
  payers: 'who paid',
  participants: 'participants',
};

/** One readable line per expense activity entry. */
export function describeExpenseEvent(entry) {
  const actor = entry.actor?.full_name ?? 'Someone';
  const d = entry.details ?? {};
  const currency = d.currency ?? 'INR';
  switch (entry.action) {
    case 'expense_created':
      return `${actor} added “${d.title}” (${formatMinor(d.amount_minor, currency)})`;
    case 'expense_deleted':
      return `${actor} deleted “${d.title}” (${formatMinor(d.amount_minor, currency)})`;
    case 'expense_split_recalculated':
      return `${actor} recalculated the split of “${d.title}” (revision ${d.revision})`;
    case 'expense_updated': {
      const changed = Object.keys(d.changes ?? {}).map((k) => FIELD_LABELS[k] ?? k);
      return `${actor} updated “${d.title}”${changed.length ? ` — ${changed.join(', ')}` : ''}`;
    }
    default:
      return null;
  }
}

/** Human details of an expense_updated entry: [{label, from, to}]. */
export function describeChanges(changes = {}, currency = 'INR') {
  const out = [];
  const money = (v) => formatMinor(v, currency);
  const dateText = (v) => (v ? formatExpenseDate(v) : 'none');
  const timeText = (v) => v ?? 'none';
  const people = (list = []) => list.map((p) => `${p.name ?? 'Former member'} ${money(p.amount_minor)}`).join(', ');
  if (changes.title) out.push({ label: 'Title', from: changes.title.old, to: changes.title.new });
  if (changes.amount_minor) out.push({ label: 'Amount', from: money(changes.amount_minor.old), to: money(changes.amount_minor.new) });
  if (changes.category) out.push({ label: 'Category', from: changes.category.old, to: changes.category.new });
  if (changes.expense_date) out.push({ label: 'Date', from: dateText(changes.expense_date.old), to: dateText(changes.expense_date.new) });
  if (changes.expense_time) out.push({ label: 'Time', from: timeText(changes.expense_time.old), to: timeText(changes.expense_time.new) });
  if (changes.split_type) {
    out.push({ label: 'Split', from: SPLIT_TYPES[changes.split_type.old]?.short, to: SPLIT_TYPES[changes.split_type.new]?.short });
  }
  if (changes.payers) out.push({ label: 'Paid by', from: people(changes.payers.old), to: people(changes.payers.new) });
  if (changes.participants) {
    const p = changes.participants;
    const bits = [];
    if (p.added?.length) bits.push(`added ${p.added.map((x) => x.name ?? 'someone').join(', ')}`);
    if (p.removed?.length) bits.push(`removed ${p.removed.map((x) => x.name ?? 'someone').join(', ')}`);
    if (p.split_values_changed) bits.push('changed split values');
    out.push({ label: 'Participants', text: `${bits.join('; ')} (${p.old_count} → ${p.new_count} people)` });
  }
  if (changes.description) out.push({ label: 'Notes', text: 'edited' });
  return out;
}

/** UI hint only; the server decides. */
export function canAddExpense(trip) {
  return Boolean(trip?.permissions?.includes(EXPENSE_PERMISSIONS.add)) && trip?.status !== 'archived';
}
