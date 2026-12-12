import { api } from './apiClient';

export const notificationService = {
  list: ({ category, unread, page, pageSize } = {}) =>
    api
      .get('/notifications', { params: { category: category || undefined, unread: unread || undefined, page, page_size: pageSize } })
      .then((r) => r.data),
  unreadCount: () => api.get('/notifications/unread-count').then((r) => r.data),
  /** Fingerprints of my trips and inbox: one that differs from last time has changed. */
  updates: () => api.get('/updates').then((r) => r.data),
  markRead: (id) => api.patch(`/notifications/${id}/read`).then((r) => r.data),
  markAllRead: (category) => api.patch('/notifications/read-all', null, { params: { category: category || undefined } }).then((r) => r.data),
  dismiss: (id) => api.delete(`/notifications/${id}`).then(() => undefined),
  preferences: () => api.get('/notification-preferences').then((r) => r.data),
  updatePreferences: (changes) => api.patch('/notification-preferences', changes).then((r) => r.data),
};
