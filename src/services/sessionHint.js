// A non-sensitive flag ("this browser may have a session cookie") that lets the
// app skip a pointless /auth/refresh call for visitors who never signed in.
// It holds no token; the real credential is the HttpOnly cookie.
const KEY = 'tripzy.session';

export const sessionHint = {
  has: () => {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  },
  set: () => {
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* storage unavailable (private mode) – harmless */
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  },
};
