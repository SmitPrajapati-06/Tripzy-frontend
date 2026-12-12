import { api } from './apiClient';

const base = (tripId) => `/trips/${tripId}`;

/** Serialise list filters; repeated `category` values become ?category=a&category=b. */
export function toExpenseParams({ q, categories, paidBy, participant, createdBy, dateFrom, dateTo, sort, status, page, pageSize } = {}) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  (categories ?? []).forEach((c) => params.append('category', c));
  if (paidBy) params.set('paid_by', paidBy);
  if (participant) params.set('participant', participant);
  if (createdBy) params.set('created_by', createdBy);
  if (dateFrom) params.set('date_from', dateFrom);
  if (dateTo) params.set('date_to', dateTo);
  if (sort) params.set('sort', sort);
  if (status) params.set('status', status);
  if (page) params.set('page', String(page));
  if (pageSize) params.set('page_size', String(pageSize));
  return params;
}

/** Expenses (Phase 4) and splits (Phase 5). Every amount is an integer number of minor units (paise). */
export const expenseService = {
  categories: (tripId) => api.get(`${base(tripId)}/expense-categories`).then((r) => r.data),
  list: (tripId, query) => api.get(`${base(tripId)}/expenses`, { params: toExpenseParams(query) }).then((r) => r.data),
  summary: (tripId) => api.get(`${base(tripId)}/expenses/summary`).then((r) => r.data),
  get: (tripId, id) => api.get(`${base(tripId)}/expenses/${id}`).then((r) => r.data),
  history: (tripId, id, { page = 1, pageSize = 20 } = {}) =>
    api.get(`${base(tripId)}/expenses/${id}/history`, { params: { page, page_size: pageSize } }).then((r) => r.data),
  create: (tripId, payload, idempotencyKey) =>
    api
      .post(`${base(tripId)}/expenses`, payload, { headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {} })
      .then((r) => r.data),
  update: (tripId, id, changes) => api.patch(`${base(tripId)}/expenses/${id}`, changes).then((r) => r.data),
  remove: (tripId, id) => api.delete(`${base(tripId)}/expenses/${id}`).then(() => id),

  // Phase 5: server-calculated splits. Clients never send shares, only the configuration.
  split: (tripId, id) => api.get(`${base(tripId)}/expenses/${id}/split`).then((r) => r.data),
  splitHistory: (tripId, id, { page = 1, pageSize = 10 } = {}) =>
    api.get(`${base(tripId)}/expenses/${id}/split-history`, { params: { page, page_size: pageSize } }).then((r) => r.data),
  recalculate: (tripId, id) => api.post(`${base(tripId)}/expenses/${id}/recalculate`).then((r) => r.data),
  previewSplit: (tripId, payload) => api.post(`${base(tripId)}/expenses/split-preview`, payload).then((r) => r.data),
};
