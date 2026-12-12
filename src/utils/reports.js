import { formatDateRange, formatTripDate } from './trips';

export const PERIODS = [
  { value: 'all', label: 'All time' },
  { value: 'today', label: 'Today' },
  { value: 'last_7_days', label: 'Last 7 days' },
  { value: 'last_30_days', label: 'Last 30 days' },
  { value: 'this_month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'custom', label: 'Custom range' },
];

export const TOP_SORTS = [
  { value: 'amount_desc', label: 'Highest first' },
  { value: 'amount_asc', label: 'Lowest first' },
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
];
export const TOP_PAGE_SIZE = 5;
export const MEMBER_PAGE_SIZE = 10;

export const GRANULARITIES = { day: 'Day', week: 'Week', month: 'Month' };

export const CSV_REPORTS = [
  { value: 'expenses', label: 'Expenses', hint: 'One row per expense, with payers and participants' },
  { value: 'transactions', label: 'Payments and shares', hint: 'One row per person per expense' },
  { value: 'categories', label: 'Category summary', hint: 'Total, count and percentage per category' },
  { value: 'members', label: 'Member summary', hint: 'Paid, share and current balance per person' },
  { value: 'budget', label: 'Budget summary', hint: 'The trip’s budget against its spending' },
];

/** "Last 7 days (4 – 10 Dec 2026)": the dates the server actually used. */
export function periodText({ preset, date_from: from, date_to: to }) {
  if (preset === 'all') return 'All time';
  let dates = '';
  if (from && to) dates = formatDateRange(from, to);
  else if (from) dates = `from ${formatTripDate(from)}`;
  else if (to) dates = `until ${formatTripDate(to)}`;
  if (preset === 'custom') return dates;
  return `${PERIODS.find((p) => p.value === preset)?.label ?? preset} (${dates})`;
}

/* --- Colours -------------------------------------------------------------------------
 * Checked with a colour-blindness validator, as an ordered set. Text never uses
 * them, and everything they show is also written out. */
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const PAID_COLOR = SERIES[0];
export const SHARE_COLOR = SERIES[1];
export const BAR_COLOR = '#7c3aed';
export const REST_COLOR = '#94a3b8';

const CATEGORY_ORDER = [
  'food_dining', 'accommodation', 'transportation', 'flights_tickets', 'shopping', 'groceries',
  'entertainment', 'activities', 'fuel', 'medical', 'utilities', 'other',
];

/**
 * Slices for the donut: the largest few categories, and the rest as one grey
 * slice. A category prefers its own colour wherever it appears.
 */
export function donutSlices(rows, shown = 6) {
  const large = rows.length <= shown ? rows : rows.slice(0, shown - 1);
  const rest = rows.slice(large.length);
  const taken = new Set();
  const colors = new Map();
  const slotOf = (id) => Math.max(0, CATEGORY_ORDER.indexOf(id));
  [...large]
    .sort((a, b) => slotOf(a.category.id) - slotOf(b.category.id))
    .forEach(({ category }) => {
      let slot = slotOf(category.id) % SERIES.length;
      while (taken.has(slot)) slot = (slot + 1) % SERIES.length;
      taken.add(slot);
      colors.set(category.id, SERIES[slot]);
    });
  const slices = large.map((r) => ({
    id: r.category.id, name: r.category.name, total_minor: r.total_minor, percent_bp: r.percent_bp, count: r.expense_count, fill: colors.get(r.category.id),
  }));
  if (rest.length) {
    slices.push({
      id: '_rest',
      name: `${rest.length} smaller categories`,
      total_minor: rest.reduce((sum, r) => sum + r.total_minor, 0),
      percent_bp: rest.reduce((sum, r) => sum + r.percent_bp, 0),
      count: rest.reduce((sum, r) => sum + r.expense_count, 0),
      fill: REST_COLOR,
    });
  }
  return slices;
}

/** Short axis labels: ₹500, ₹12K, ₹1.5L, ₹2Cr. Exact amounts are in tooltips and tables. */
export function compactMinor(minor, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1, minimumFractionDigits: 0 }).format(minor / 100);
}

/** A period's label on the trend chart. */
export function pointLabel({ start, end }, granularity, { long = false } = {}) {
  if (granularity === 'month') return formatTripDate(start, { month: long ? 'long' : 'short', year: long ? 'numeric' : '2-digit' });
  if (granularity === 'week' && long) return formatDateRange(start, end);
  return formatTripDate(start, long ? undefined : { day: 'numeric', month: 'short' });
}

/** Save a file the server sent. */
export function saveFile({ blob, name }) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
