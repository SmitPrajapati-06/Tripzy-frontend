// Mirrors backend/app/schemas/trip.py. The backend remains the authority.
import { getCover } from './covers';

export const TRIP_NAME_MAX = 100;
export const DESTINATION_MAX = 120;
export const DESCRIPTION_MAX = 2000;
export const BUDGET_MAX = 9_999_999_999.99;
export const MIN_DATE = '2000-01-01';
export const MAX_DATE = '2100-12-31';

const BUDGET_RE = /^\d{1,10}(\.\d{1,2})?$/;

/** Same normalisation as the backend: trim and collapse inner whitespace. */
export const singleLine = (value = '') => value.normalize('NFC').replace(/\s+/g, ' ').trim();
const multiLine = (value = '') =>
  value
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[^\S\n]+/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
const cleanBudget = (value = '') => value.replace(/[,\s₹]/g, '');

export const emptyTripValues = {
  name: '',
  destination: '',
  description: '',
  coverId: '',
  startDate: '',
  endDate: '',
  budget: '',
  currency: 'INR',
};

const requiredText = (label, max) => (value) => {
  const text = singleLine(value);
  if (!text) return `${label} is required`;
  if (text.length > max) return `${label} must be at most ${max} characters`;
  return null;
};

const validDate = (label) => (value) => {
  if (!value) return `${label} is required`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return `Enter a valid ${label.toLowerCase()}`;
  if (value < MIN_DATE || value > MAX_DATE) return 'Date must be between 2000 and 2100';
  return null;
};

export const tripValidators = {
  name: requiredText('Trip name', TRIP_NAME_MAX),
  destination: requiredText('Destination', DESTINATION_MAX),
  description: (value) =>
    multiLine(value).length > DESCRIPTION_MAX ? `Description must be at most ${DESCRIPTION_MAX} characters` : null,
  coverId: (value) => (value && getCover(value) ? null : 'Choose a cover image'),
  startDate: validDate('Start date'),
  endDate: (value, all) => {
    const error = validDate('End date')(value);
    if (error) return error;
    if (all.startDate && value < all.startDate) return 'End date cannot be earlier than the start date';
    return null;
  },
  budget: (value) => {
    const text = cleanBudget(value);
    if (!text) return null;
    if (text.startsWith('-')) return 'Budget cannot be negative';
    if (!BUDGET_RE.test(text)) return 'Enter an amount with up to 2 decimal places';
    if (Number(text) > BUDGET_MAX) return 'Budget is too large';
    return null;
  },
};

/** Backend field name -> form field name, for server-side validation errors. */
export const TRIP_FIELD_MAP = {
  name: 'name',
  destination: 'destination',
  description: 'description',
  cover_id: 'coverId',
  start_date: 'startDate',
  end_date: 'endDate',
  estimated_budget: 'budget',
  currency: 'currency',
};

export function toTripPayload(values) {
  const description = multiLine(values.description);
  const budget = cleanBudget(values.budget);
  return {
    name: singleLine(values.name),
    destination: singleLine(values.destination),
    description: description || null,
    cover_id: values.coverId,
    start_date: values.startDate,
    end_date: values.endDate,
    estimated_budget: budget ? budget : null,
    currency: values.currency || 'INR',
  };
}

export function tripToFormValues(trip) {
  return {
    name: trip.name,
    destination: trip.destination,
    description: trip.description ?? '',
    coverId: trip.cover_id,
    startDate: trip.start_date,
    endDate: trip.end_date,
    budget: trip.estimated_budget == null ? '' : String(Number(trip.estimated_budget)),
    currency: trip.currency,
  };
}

const sameBudget = (a, b) => (a == null || b == null ? a == b : Number(a) === Number(b)); // eslint-disable-line eqeqeq

/** Only the fields that actually changed, so a PATCH never rewrites untouched data. */
export function diffTrip(trip, payload) {
  const changes = {};
  Object.entries(payload).forEach(([field, value]) => {
    const current = trip[field] ?? null;
    const equal = field === 'estimated_budget' ? sameBudget(current, value) : current === value;
    if (!equal) changes[field] = value;
  });
  return changes;
}
