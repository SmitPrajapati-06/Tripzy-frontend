import { api, refreshSession } from './apiClient';

export const authService = {
  register: (payload) =>
    api
      .post('/auth/register', {
        full_name: payload.fullName,
        email: payload.email,
        password: payload.password,
        confirm_password: payload.confirmPassword,
      })
      .then((r) => r.data),

  login: ({ email, password, rememberMe }) =>
    api.post('/auth/login', { email, password, remember_me: rememberMe }, { skipAuthRefresh: true }).then((r) => r.data),

  logout: () => api.post('/auth/logout', null, { skipAuthRefresh: true }).then((r) => r.data),

  refresh: () => refreshSession(),

  verifyEmail: (token) => api.post('/auth/verify-email', { token }).then((r) => r.data),

  resendVerification: (email) => api.post('/auth/resend-verification', { email }).then((r) => r.data),

  forgotPassword: (email) => api.post('/auth/forgot-password', { email }).then((r) => r.data),

  resetPassword: ({ token, newPassword, confirmPassword }) =>
    api
      .post('/auth/reset-password', { token, new_password: newPassword, confirm_password: confirmPassword })
      .then((r) => r.data),
};
