import { API_BASE_URL } from './apiClient';

/*
 * Unexpected errors in the browser, sent to the backend's log. Anonymous: no
 * user, no query strings (they can hold invitation or reset tokens).
 */

const MAX_REPORTS = 5; // per page load, so an error loop can't flood the server
const SECRETS = /\?\S*|\bBearer\s+\S+/g;
const clean = (text, max) => String(text ?? '').replace(SECRETS, '').slice(0, max);

let sent = 0;
const seen = new Set();

/** After a deployment, an open tab may ask for a page whose file no longer exists. */
export const isOutdatedBuild = (error) =>
  /dynamically imported module|module script failed|Unable to preload/i.test(error?.message ?? '');

export function reportError(error) {
  const message = clean(error?.message || error || 'Unknown error', 500);
  if (!message || import.meta.env.DEV || isOutdatedBuild(error) || seen.has(message) || sent >= MAX_REPORTS) return;
  seen.add(message);
  sent += 1;
  fetch(`${API_BASE_URL}/client-errors`, {
    method: 'POST',
    keepalive: true,
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, path: clean(window.location.pathname, 200), stack: clean(error?.stack, 2000) }),
  }).catch(() => {});
}

export function watchForErrors() {
  window.addEventListener('error', (event) => event.error && reportError(event.error));
  window.addEventListener('unhandledrejection', (event) => event.reason instanceof Error && reportError(event.reason));
}
