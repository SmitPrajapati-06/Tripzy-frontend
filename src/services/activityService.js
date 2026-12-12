import { api } from './apiClient';

/** The reader's time zone, so "from 3 March" means their 3 March. */
const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

const toParams = ({ category, action, memberId, q, dateFrom, dateTo, sort, cursor, limit } = {}) => ({
  category: category || undefined,
  action: action || undefined,
  member_id: memberId || undefined,
  search: q || undefined,
  date_from: dateFrom || undefined,
  date_to: dateTo || undefined,
  timezone: dateFrom || dateTo ? timezone() : undefined,
  sort: sort === 'oldest' ? 'oldest' : undefined,
  cursor: cursor || undefined,
  limit,
});

/** Phase 8: the activity history. Read-only; entries are only ever written by the server. */
export const activityService = {
  trip: (tripId, query) => api.get(`/trips/${tripId}/activities`, { params: toParams(query) }).then((r) => r.data),
  mine: (query) => api.get('/users/me/activities', { params: toParams(query) }).then((r) => r.data),
  get: (id) => api.get(`/activities/${id}`).then((r) => r.data),
};
