import { CalendarClock, CheckCircle2, Archive, Plane } from 'lucide-react';

// Mirrors backend app/core/trip_covers.py SUPPORTED_CURRENCIES.
export const CURRENCIES = [{ code: 'INR', label: 'Indian Rupee (₹)' }];

export const TRIP_STATUS = {
  upcoming: { label: 'Upcoming', icon: CalendarClock, badge: 'bg-sky-100 text-sky-700 ring-sky-200', dot: 'bg-sky-500' },
  active: { label: 'Active', icon: Plane, badge: 'bg-emerald-100 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' },
  completed: { label: 'Completed', icon: CheckCircle2, badge: 'bg-brand-100 text-brand-700 ring-brand-200', dot: 'bg-brand-500' },
  archived: { label: 'Archived', icon: Archive, badge: 'bg-slate-100 text-slate-600 ring-slate-200', dot: 'bg-slate-400' },
};

export const SORT_OPTIONS = [
  { value: 'created_at:desc', label: 'Newest first' },
  { value: 'created_at:asc', label: 'Oldest first' },
  { value: 'start_date:asc', label: 'Start date (soonest)' },
  { value: 'start_date:desc', label: 'Start date (latest)' },
  { value: 'name:asc', label: 'Name (A–Z)' },
  { value: 'name:desc', label: 'Name (Z–A)' },
];

export const PERMISSIONS = {
  manage: 'trip:manage_settings',
  delete: 'trip:delete',
  reports: 'report:view',
};

/** UI hint only; the backend enforces every permission. */
export function can(trip, permission) {
  return Boolean(trip?.permissions?.includes(permission));
}

/** Parse "YYYY-MM-DD" as a local calendar date (no timezone shift). */
export function parseDate(value) {
  if (!value) return null;
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatTripDate(value, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  const date = parseDate(value);
  return date ? new Intl.DateTimeFormat(undefined, options).format(date) : '—';
}

export function formatDateRange(start, end) {
  if (!start || !end) return '—';
  if (start === end) return formatTripDate(start);
  const s = parseDate(start);
  const e = parseDate(end);
  const sameYear = s.getFullYear() === e.getFullYear();
  const startText = formatTripDate(start, sameYear ? { day: 'numeric', month: 'short' } : undefined);
  return `${startText} – ${formatTripDate(end)}`;
}

export function tripLengthDays(start, end) {
  const s = parseDate(start);
  const e = parseDate(end);
  if (!s || !e) return 0;
  return Math.round((e - s) / 86_400_000) + 1;
}

export function formatMoney(amount, currency = 'INR') {
  if (amount === null || amount === undefined || amount === '') return null;
  const value = Number(amount);
  if (Number.isNaN(value)) return null;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

/** Local "today" as YYYY-MM-DD for date inputs. */
export function todayISO() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function newRequestId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export const memberLabel = (count) => `${count} ${count === 1 ? 'member' : 'members'}`;

/** A human line about where the trip is in time, computed from real dates. */
export function timelineText(trip, today = todayISO()) {
  if (trip.status === 'completed') return 'Trip completed';
  if (trip.status === 'archived') return 'Archived';
  const days = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86_400_000);
  if (today < trip.start_date) {
    const n = days(today, trip.start_date);
    return n === 1 ? 'Starts tomorrow' : `Starts in ${n} days`;
  }
  if (today <= trip.end_date) {
    return `Day ${days(trip.start_date, today) + 1} of ${tripLengthDays(trip.start_date, trip.end_date)}`;
  }
  return 'Trip dates have passed — mark it completed in Settings when you are done';
}
