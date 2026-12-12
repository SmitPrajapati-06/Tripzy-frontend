import { api } from './apiClient';

const base = (tripId) => `/trips/${tripId}`;
const pageParams = ({ page, pageSize, status } = {}) => {
  const params = {};
  if (page) params.page = page;
  if (pageSize) params.page_size = pageSize;
  if (status) params.status = status;
  return params;
};

/**
 * Phase 3 API. Invitation tokens are always sent in a POST body (never in a
 * URL path) so they stay out of server access logs.
 */
export const memberService = {
  /** What each role may do, straight from the backend's policy. */
  roles: () => api.get('/trip-roles').then((r) => r.data),
  list: (tripId, query) => api.get(`${base(tripId)}/members`, { params: pageParams(query) }).then((r) => r.data),
  get: (tripId, memberId) => api.get(`${base(tripId)}/members/${memberId}`).then((r) => r.data),
  changeRole: (tripId, memberId, role) => api.patch(`${base(tripId)}/members/${memberId}/role`, { role }).then((r) => r.data),
  remove: (tripId, memberId) => api.delete(`${base(tripId)}/members/${memberId}`).then(() => memberId),
  leave: (tripId) => api.post(`${base(tripId)}/leave`).then((r) => r.data),
  activity: (tripId, query) => api.get(`${base(tripId)}/activity`, { params: pageParams(query) }).then((r) => r.data),

  invite: (tripId, emails, role) => api.post(`${base(tripId)}/invitations`, { emails, role }).then((r) => r.data),
  listInvitations: (tripId, query) => api.get(`${base(tripId)}/invitations`, { params: pageParams(query) }).then((r) => r.data),
  resendInvitation: (tripId, id) => api.post(`${base(tripId)}/invitations/${id}/resend`).then((r) => r.data),
  revokeInvitation: (tripId, id) => api.post(`${base(tripId)}/invitations/${id}/revoke`).then((r) => r.data),

  createLink: (tripId, body) => api.post(`${base(tripId)}/invitation-links`, body).then((r) => r.data),
  listLinks: (tripId, query) => api.get(`${base(tripId)}/invitation-links`, { params: pageParams(query) }).then((r) => r.data),
  regenerateLink: (tripId, id) => api.post(`${base(tripId)}/invitation-links/${id}/regenerate`).then((r) => r.data),
  revokeLink: (tripId, id) => api.post(`${base(tripId)}/invitation-links/${id}/revoke`).then((r) => r.data),

  preview: (token) => api.post('/invitations/preview', { token }).then((r) => r.data),
  accept: (token) => api.post('/invitations/accept', { token }).then((r) => r.data),
  decline: (token) => api.post('/invitations/decline', { token }).then((r) => r.data),
  mine: () => api.get('/invitations/mine').then((r) => r.data),
  acceptMine: (id) => api.post(`/invitations/mine/${id}/accept`).then((r) => r.data),
  declineMine: (id) => api.post(`/invitations/mine/${id}/decline`).then((r) => r.data),
};
