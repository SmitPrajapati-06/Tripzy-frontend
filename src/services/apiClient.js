import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

/**
 * Centralised HTTP client.
 *
 * - The access token lives only in Redux memory and is attached per request.
 * - The refresh token is an HttpOnly cookie the browser sends to /auth/* only;
 *   JavaScript can never read it.
 * - On a 401 the client performs ONE shared refresh (single-flight) and retries
 *   the original request once. Concurrent 401s wait for the same refresh, so a
 *   rotated refresh token is never presented twice.
 */
export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 20000,
  // Required by the backend on cookie-authenticated endpoints (CSRF defence).
  headers: { 'X-Tripzy-Client': 'web' },
});

const handlers = {
  getAccessToken: () => null,
  onRefreshed: () => {},
  onSessionExpired: () => {},
};

/** Wire the client to the store without a circular import. */
export function configureApiClient(next) {
  Object.assign(handlers, next);
}

const RETRYABLE_401_CODES = new Set(['token_expired', 'invalid_token', 'session_expired']);
/** The server refused the session. Anything else (offline, 5xx, 429) says nothing about it. */
export const isSessionRefused = (error) => [401, 403].includes(error?.response?.status);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let refreshInFlight = null;

async function performRefresh() {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { data } = await api.post('/auth/refresh', null, { skipAuthRefresh: true });
      return data;
    } catch (error) {
      // Another tab rotated the cookie a moment ago; the browser now holds the
      // new cookie, so retrying once succeeds.
      if (attempt === 0 && error.response?.data?.error?.code === 'refresh_conflict') {
        await sleep(250);
        continue;
      }
      throw error;
    }
  }
  throw new Error('unreachable');
}

/** Single-flight refresh. Resolves with { access_token, expires_in, user }. */
export function refreshSession() {
  if (!refreshInFlight) {
    refreshInFlight = performRefresh()
      .then((data) => {
        handlers.onRefreshed(data);
        return data;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

api.interceptors.request.use((config) => {
  const token = handlers.getAccessToken();
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error;
    const code = response?.data?.error?.code;
    const shouldRefresh =
      response?.status === 401 &&
      config &&
      !config.skipAuthRefresh &&
      !config._retried &&
      RETRYABLE_401_CODES.has(code) &&
      Boolean(config.headers?.Authorization);

    if (!shouldRefresh) throw error;

    config._retried = true;
    try {
      const data = await refreshSession();
      config.headers.Authorization = `Bearer ${data.access_token}`;
      return api(config);
    } catch (refreshError) {
      // Being offline for a moment must not sign anyone out.
      if (!isSessionRefused(refreshError)) throw refreshError;
      handlers.onSessionExpired();
      throw error;
    }
  },
);
