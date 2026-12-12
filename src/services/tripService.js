import { api } from './apiClient';

/** Serialise list params; repeated `status` values become ?status=a&status=b. */
function toSearchParams({ statuses, q, destination, sort, order, page, pageSize } = {}) {
  const params = new URLSearchParams();
  (statuses ?? []).forEach((s) => params.append('status', s));
  if (q) params.set('q', q);
  if (destination) params.set('destination', destination);
  if (sort) params.set('sort', sort);
  if (order) params.set('order', order);
  if (page) params.set('page', String(page));
  if (pageSize) params.set('page_size', String(pageSize));
  return params;
}

export const tripService = {
  list: (query) => api.get('/trips', { params: toSearchParams(query) }).then((r) => r.data),
  listArchived: (query) => api.get('/trips/archived', { params: toSearchParams(query) }).then((r) => r.data),
  stats: () => api.get('/trips/stats').then((r) => r.data),
  get: (id) => api.get(`/trips/${id}`).then((r) => r.data),
  create: (payload, idempotencyKey) =>
    api.post('/trips', payload, { headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {} }).then((r) => r.data),
  update: (id, changes) => api.patch(`/trips/${id}`, changes).then((r) => r.data),
  changeStatus: (id, status) => api.patch(`/trips/${id}/status`, { status }).then((r) => r.data),
  archive: (id) => api.post(`/trips/${id}/archive`).then((r) => r.data),
  restore: (id) => api.post(`/trips/${id}/restore`).then((r) => r.data),
  remove: (id) => api.delete(`/trips/${id}`).then(() => id),
};
