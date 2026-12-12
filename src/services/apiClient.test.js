import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, configureApiClient } from './apiClient';

function response(config, status, data) {
  const res = { status, data, headers: {}, config, statusText: String(status) };
  if (status >= 400) {
    const error = new Error(`HTTP ${status}`);
    error.config = config;
    error.response = res;
    return Promise.reject(error);
  }
  return Promise.resolve(res);
}

describe('api client token refresh', () => {
  let token;
  let refreshCalls;
  let onExpired;

  beforeEach(() => {
    token = 'expired-token';
    refreshCalls = 0;
    onExpired = vi.fn();
    configureApiClient({
      getAccessToken: () => token,
      onRefreshed: (data) => {
        token = data.access_token;
      },
      onSessionExpired: onExpired,
    });
  });

  it('refreshes once for concurrent 401s and retries each request', async () => {
    api.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        refreshCalls += 1;
        expect(config.headers['X-Tripzy-Client']).toBe('web');
        await new Promise((r) => setTimeout(r, 20));
        return response(config, 200, { access_token: 'fresh-token', expires_in: 900 });
      }
      if (config.headers.Authorization === 'Bearer fresh-token') return response(config, 200, { ok: config.url });
      return response(config, 401, { error: { code: 'token_expired', message: 'expired' } });
    };
    const results = await Promise.all([api.get('/users/me'), api.get('/users/me'), api.patch('/users/me', {})]);
    expect(refreshCalls).toBe(1);
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(onExpired).not.toHaveBeenCalled();
  });

  it('signals session expiry when the refresh fails', async () => {
    api.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') return response(config, 401, { error: { code: 'session_expired', message: 'x' } });
      return response(config, 401, { error: { code: 'token_expired', message: 'x' } });
    };
    await expect(api.get('/users/me')).rejects.toMatchObject({ response: { status: 401 } });
    expect(onExpired).toHaveBeenCalledTimes(1);
  });

  it.each([['offline', null], ['the server is down', 503]])('keeps the session when the refresh fails because %s', async (_, status) => {
    api.defaults.adapter = async (config) => {
      if (config.url !== '/auth/refresh') return response(config, 401, { error: { code: 'token_expired', message: 'x' } });
      if (status) return response(config, status, { error: { code: 'database_unavailable', message: 'x' } });
      throw Object.assign(new Error('Network Error'), { config });
    };
    await expect(api.get('/users/me')).rejects.toThrow();
    expect(onExpired).not.toHaveBeenCalled();
  });

  it('retries a refresh once after a multi-tab rotation race', async () => {
    let attempts = 0;
    api.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        attempts += 1;
        if (attempts === 1) return response(config, 401, { error: { code: 'refresh_conflict', message: 'retry' } });
        return response(config, 200, { access_token: 'fresh-token', expires_in: 900 });
      }
      if (config.headers.Authorization === 'Bearer fresh-token') return response(config, 200, {});
      return response(config, 401, { error: { code: 'token_expired', message: 'x' } });
    };
    await expect(api.get('/users/me')).resolves.toMatchObject({ status: 200 });
    expect(attempts).toBe(2);
  });

  it('does not try to refresh for non-auth errors', async () => {
    api.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') refreshCalls += 1;
      return response(config, 403, { error: { code: 'email_not_verified', message: 'x' } });
    };
    await expect(api.get('/users/me')).rejects.toMatchObject({ response: { status: 403 } });
    expect(refreshCalls).toBe(0);
  });
});
