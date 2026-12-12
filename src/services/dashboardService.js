import { api } from './apiClient';

/** The signed-in user's dashboard (Phase 7). Every number is calculated by the server. */
export const dashboardService = {
  summary: () => api.get('/dashboard/summary').then((r) => r.data),
  trips: ({ q, status, sort, page, pageSize } = {}) =>
    api
      .get('/dashboard/trips', { params: { q: q || undefined, status: status || undefined, sort, page, page_size: pageSize } })
      .then((r) => r.data),
  activity: (limit) => api.get('/dashboard/recent-activity', { params: { limit } }).then((r) => r.data),
  pendingActions: () => api.get('/dashboard/pending-actions').then((r) => r.data),
};
