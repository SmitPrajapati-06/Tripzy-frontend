import { api } from './apiClient';

export const userService = {
  getMe: () => api.get('/users/me').then((r) => r.data),

  /** @param {{ full_name?: string, avatar_id?: string | null }} changes */
  updateMe: (changes) => api.patch('/users/me', changes).then((r) => r.data),

  changePassword: ({ currentPassword, newPassword, confirmPassword }) =>
    api
      .post('/users/me/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      })
      .then((r) => r.data),

  requestEmailChange: ({ newEmail, currentPassword }) =>
    api.post('/users/me/email-change', { new_email: newEmail, current_password: currentPassword }).then((r) => r.data),
};
