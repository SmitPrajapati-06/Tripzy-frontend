import { describe, expect, it, vi, beforeEach } from 'vitest';
import { makeStore } from '../../app/store';
import { bootstrapSession, loginUser, logoutUser, sessionExpired } from './authSlice';
import { authService } from '../../services/authService';
import { apiError, testUser } from '../../test/utils';

vi.mock('../../services/authService', () => ({
  authService: { login: vi.fn(), logout: vi.fn(), refresh: vi.fn() },
}));

const session = { access_token: 'tok', expires_in: 900, user: testUser };

describe('auth state', () => {
  beforeEach(() => vi.clearAllMocks());

  it('skips the refresh call when this browser never signed in', async () => {
    const store = makeStore();
    await store.dispatch(bootstrapSession());
    expect(authService.refresh).not.toHaveBeenCalled();
    expect(store.getState().auth.status).toBe('unauthenticated');
  });

  it('restores a session from the refresh cookie exactly once', async () => {
    localStorage.setItem('tripzy.session', '1');
    authService.refresh.mockResolvedValue(session);
    const store = makeStore();
    await Promise.all([store.dispatch(bootstrapSession()), store.dispatch(bootstrapSession())]);
    expect(authService.refresh).toHaveBeenCalledTimes(1);
    expect(store.getState().auth).toMatchObject({ status: 'authenticated', accessToken: 'tok' });
    expect(store.getState().user.current).toEqual(testUser);
  });

  it('clears the hint when restoring fails', async () => {
    localStorage.setItem('tripzy.session', '1');
    authService.refresh.mockRejectedValue(apiError(401, 'session_expired', 'x'));
    const store = makeStore();
    await store.dispatch(bootstrapSession());
    expect(store.getState().auth.status).toBe('unauthenticated');
    expect(localStorage.getItem('tripzy.session')).toBeNull();
  });

  it.each([
    ['the network is down', new Error('Network Error')],
    ['the server is failing', apiError(503, 'database_unavailable', 'x')],
    ['we are rate limited', apiError(429, 'rate_limited', 'x')],
  ])('does not sign anyone out when %s, and can try again', async (_, error) => {
    localStorage.setItem('tripzy.session', '1');
    authService.refresh.mockRejectedValueOnce(error).mockResolvedValueOnce(session);
    const store = makeStore();
    await store.dispatch(bootstrapSession());
    expect(store.getState().auth.status).toBe('unreachable');
    expect(localStorage.getItem('tripzy.session')).toBe('1');
    await store.dispatch(bootstrapSession());
    expect(store.getState().auth.status).toBe('authenticated');
  });

  it('login then logout fully resets auth and user state', async () => {
    authService.login.mockResolvedValue(session);
    authService.logout.mockResolvedValue({});
    const store = makeStore();
    await store.dispatch(loginUser({ email: 'a@b.co', password: 'x', rememberMe: false }));
    expect(store.getState().auth.accessToken).toBe('tok');
    await store.dispatch(logoutUser());
    expect(store.getState().auth).toMatchObject({ accessToken: null, status: 'unauthenticated' });
    expect(store.getState().user.current).toBeNull();
    expect(localStorage.getItem('tripzy.session')).toBeNull();
  });

  it('clears local state on logout even if the network call fails', async () => {
    authService.login.mockResolvedValue(session);
    authService.logout.mockRejectedValue(new Error('offline'));
    const store = makeStore();
    await store.dispatch(loginUser({ email: 'a@b.co', password: 'x' }));
    await store.dispatch(logoutUser());
    expect(store.getState().auth.status).toBe('unauthenticated');
  });

  it('sessionExpired wipes the token and user', async () => {
    authService.login.mockResolvedValue(session);
    const store = makeStore();
    await store.dispatch(loginUser({ email: 'a@b.co', password: 'x' }));
    store.dispatch(sessionExpired());
    expect(store.getState().auth.accessToken).toBeNull();
    expect(store.getState().user.current).toBeNull();
  });
});
