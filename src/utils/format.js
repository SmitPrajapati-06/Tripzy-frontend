export function formatDate(value, options = { dateStyle: 'medium' }) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, options).format(date);
}

/** "5 minutes ago", "yesterday"; a date once it's more than a week old. */
export function timeAgo(value, now = Date.now()) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return '';
  const seconds = Math.round((date.getTime() - now) / 1000);
  const age = Math.abs(seconds);
  if (age < 45) return 'just now';
  const format = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  if (age < 3600) return format.format(Math.round(seconds / 60), 'minute');
  if (age < 86_400) return format.format(Math.round(seconds / 3600), 'hour');
  if (age < 7 * 86_400) return format.format(Math.round(seconds / 86_400), 'day');
  return formatDate(value);
}

export function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

export function firstName(name = '') {
  return name.trim().split(/\s+/)[0] || 'there';
}
