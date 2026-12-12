/*
 * Remembers an invitation token while the visitor signs in or registers in
 * this tab. sessionStorage (not localStorage): it is scoped to the tab, gone
 * when the tab closes, and never sent anywhere except the invitation API.
 */
const KEY = 'tripzy.pendingInvite';
const TOKEN_RE = /^[A-Za-z0-9_-]{20,128}$/;

export const pendingInvite = {
  get() {
    try {
      const token = sessionStorage.getItem(KEY);
      return token && TOKEN_RE.test(token) ? token : null;
    } catch {
      return null;
    }
  },
  set(token) {
    try {
      if (TOKEN_RE.test(token)) sessionStorage.setItem(KEY, token);
    } catch {
      /* storage unavailable (private mode): the link in the URL still works */
    }
  },
  clear() {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  },
  isValid: (token) => typeof token === 'string' && TOKEN_RE.test(token),
};
