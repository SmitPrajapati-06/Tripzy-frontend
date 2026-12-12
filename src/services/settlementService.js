import { api } from './apiClient';

const base = (tripId) => `/trips/${tripId}`;

/** Serialise history filters; repeated `status` values become ?status=a&status=b. */
export function toSettlementParams({ q, memberId, payerId, receiverId, statuses, dateFrom, dateTo, sort, page, pageSize } = {}) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (memberId) params.set('member_id', memberId);
  if (payerId) params.set('payer_id', payerId);
  if (receiverId) params.set('receiver_id', receiverId);
  (statuses ?? []).forEach((s) => params.append('status', s));
  if (dateFrom) params.set('date_from', dateFrom);
  if (dateTo) params.set('date_to', dateTo);
  if (sort) params.set('sort', sort);
  if (page) params.set('page', String(page));
  if (pageSize) params.set('page_size', String(pageSize));
  return params;
}

/**
 * Balances and settlements (Phase 6). Every balance, suggestion and limit is
 * calculated by the server; the client only sends who paid whom and how much
 * (integer minor units).
 */
export const settlementService = {
  balances: (tripId) => api.get(`${base(tripId)}/balances`).then((r) => r.data),
  suggestions: (tripId) => api.get(`${base(tripId)}/settlement-recommendations`).then((r) => r.data),
  list: (tripId, query) => api.get(`${base(tripId)}/settlements`, { params: toSettlementParams(query) }).then((r) => r.data),
  get: (tripId, id) => api.get(`${base(tripId)}/settlements/${id}`).then((r) => r.data),
  create: (tripId, payload, idempotencyKey) =>
    api
      .post(`${base(tripId)}/settlements`, payload, { headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {} })
      .then((r) => r.data),
  confirm: (tripId, id) => api.post(`${base(tripId)}/settlements/${id}/confirm`).then((r) => r.data),
  reject: (tripId, id, reason) => api.post(`${base(tripId)}/settlements/${id}/reject`, { reason }).then((r) => r.data),
  cancel: (tripId, id, reason) =>
    api.post(`${base(tripId)}/settlements/${id}/cancel`, reason ? { reason } : {}).then((r) => r.data),
};
