import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { Provider } from 'react-redux';
import { makeStore } from '../app/store';
import { signedInState, signedOutState } from '../test/utils';
import { realtime } from '../services/realtimeClient';
import { notificationService } from '../services/notificationService';
import { remoteDataChanged } from '../features/realtime/realtimeActions';
import { CHECK_MS, POLL_DISCONNECTED_MS, createChangeChecker, createRefresher, useRealtime } from './useRealtime';

let listener;
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(realtime, 'start').mockImplementation(() => {});
  vi.spyOn(realtime, 'stop').mockImplementation(() => {});
  vi.spyOn(realtime, 'onEvent').mockImplementation((fn) => {
    listener = fn;
    return () => {};
  });
  notificationService.unreadCount.mockClear();
});
afterEach(() => vi.useRealTimers());

const recording = () => {
  const actions = [];
  const store = { getState: () => ({ trips: { details: {} } }), dispatch: (a) => actions.push(a) };
  return { store, actions };
};
const setup = (state = signedInState()) => {
  const store = makeStore(state);
  const dispatch = vi.spyOn(store, 'dispatch');
  const hook = renderHook(() => useRealtime(), { wrapper: ({ children }) => <Provider store={store}>{children}</Provider> });
  const types = () => dispatch.mock.calls.map(([a]) => a.type).filter(Boolean);
  return { ...hook, dispatch, types };
};

describe('createRefresher', () => {
  it('turns a burst of events into one refresh', () => {
    const { store, actions } = recording();
    const refresher = createRefresher(store);
    ['t1', 't1', 't2'].forEach((trip_id) => refresher.handle({ event: 'expense.created', data: { trip_id } }));
    refresher.handle({ event: 'notification.created', data: { id: 'n' } });
    expect(actions).toEqual([]);
    vi.advanceTimersByTime(500);
    expect(actions.map((a) => a.type)).toEqual(['inbox/inboxChanged', remoteDataChanged.type]);
    expect(actions[1].payload.tripIds).toEqual(['t1', 't2']);
  });

  it('drops a trip the user lost access to', () => {
    const { store, actions } = recording();
    const refresher = createRefresher(store);
    refresher.handle({ event: 'trip.updated', data: { trip_id: 't9', change: 'access_lost' } });
    vi.advanceTimersByTime(500);
    expect(actions[0]).toMatchObject({ payload: 't9' });
    expect(actions[0].type).toMatch(/tripAccessLost/);
  });

  it('resync refreshes everything', () => {
    const { store, actions } = recording();
    createRefresher(store).handle({ event: 'resync', data: {} });
    vi.advanceTimersByTime(500);
    expect(actions.at(-1).payload).toMatchObject({ others: true, except: [] });
  });
});

describe('createChangeChecker', () => {
  const answers = (...list) => vi.fn().mockImplementation(() => {
    const next = list.shift();
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  });
  const run = async (times, load) => {
    const events = [];
    const checker = createChangeChecker((e) => events.push(e), load);
    for (let i = 0; i < times; i += 1) await checker.check();
    return events;
  };
  const now = (trips, inbox = 'i1') => ({ trips, inbox });

  it('is silent while nothing changes', async () => {
    expect(await run(3, answers(now({ a: '1' }), now({ a: '1' }), now({ a: '1' })))).toEqual([]);
  });

  it('reports the trip that changed, the new one and the one that is gone', async () => {
    const events = await run(2, answers(now({ a: '1', b: '1', c: '1' }), now({ a: '1', b: '2', d: '1' })));
    const trips = events.filter((e) => e.event === 'trip.updated').map((e) => e.data);
    expect(trips).toEqual([{ trip_id: 'b' }, { trip_id: 'c', change: 'access_lost' }, { trip_id: 'd' }]);
  });

  it('reports the inbox', async () => {
    expect(await run(2, answers(now({}), now({}, 'i2')))).toEqual([{ event: 'notification.created', data: {} }]);
  });

  it('misses nothing because of a failed check', async () => {
    const events = await run(3, answers(now({ a: '1' }), new Error('offline'), now({ a: '2' })));
    expect(events[0]).toEqual({ event: 'trip.updated', data: { trip_id: 'a' } });
  });

  it('asks one question at a time, and ignores an answer that comes after it stopped', async () => {
    let answer;
    const load = vi.fn(() => new Promise((resolve) => (answer = resolve)));
    const onEvent = vi.fn();
    const checker = createChangeChecker(onEvent, load);
    const first = checker.check();
    checker.check();
    expect(load).toHaveBeenCalledTimes(1);
    checker.stop();
    answer(now({ a: '1' }));
    await first;
    await checker.check();
    expect(load).toHaveBeenCalledTimes(1);
    expect(onEvent).not.toHaveBeenCalled();
  });
});

describe('useRealtime', () => {
  it('without a live connection notices a change within one check', async () => {
    notificationService.updates.mockResolvedValue({ trips: { t1: 'old' }, inbox: '' });
    const { dispatch, types } = setup();
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(types()).not.toContain(remoteDataChanged.type);
    notificationService.updates.mockResolvedValue({ trips: { t1: 'new' }, inbox: '' });
    await act(() => vi.advanceTimersByTimeAsync(CHECK_MS));
    expect(dispatch.mock.calls.map(([a]) => a).find((a) => a.type === remoteDataChanged.type).payload.tripIds).toEqual(['t1']);
  });

  it('misses nothing that changes right after the page opens', async () => {
    notificationService.updates.mockResolvedValue({ trips: { t1: 'old' }, inbox: '' });
    const { types } = setup();
    await act(() => vi.advanceTimersByTimeAsync(50));
    notificationService.updates.mockResolvedValue({ trips: { t1: 'new' }, inbox: '' }); // 50 ms later
    await act(() => vi.advanceTimersByTimeAsync(CHECK_MS + 1000));
    expect(types()).toContain(remoteDataChanged.type);
  });

  it('reads everything again once a connection is lost for good', async () => {
    notificationService.updates.mockResolvedValue({ trips: { t1: 'same' }, inbox: '' });
    const { types } = setup();
    act(() => listener({ event: 'connected' }));
    act(() => listener({ event: 'disconnected' }));
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(types()).not.toContain(remoteDataChanged.type); // it may come straight back
    await act(() => vi.advanceTimersByTimeAsync(1500));
    expect(types()).toContain(remoteDataChanged.type);
  });

  it('does not check while connected', async () => {
    notificationService.updates.mockClear();
    setup();
    act(() => listener({ event: 'connected' }));
    await act(() => vi.advanceTimersByTimeAsync(CHECK_MS * 5));
    expect(notificationService.updates).not.toHaveBeenCalled();
  });

  it('connects only for signed-in users and disconnects afterwards', () => {
    setup(signedOutState());
    expect(realtime.start).not.toHaveBeenCalled();
    const { unmount } = setup();
    expect(realtime.start).toHaveBeenCalledWith('test-access-token');
    unmount();
    expect(realtime.stop).toHaveBeenCalled();
  });

  it('polls while disconnected, rarely once connected', () => {
    const { types, result } = setup();
    const refreshes = () => types().filter((t) => t === remoteDataChanged.type).length;
    act(() => vi.advanceTimersByTime(POLL_DISCONNECTED_MS + 1000));
    expect(refreshes()).toBe(1);
    act(() => listener({ event: 'connected' }));
    expect(result.current).toBe(true);
    act(() => vi.advanceTimersByTime(POLL_DISCONNECTED_MS * 3));
    expect(refreshes()).toBe(1);
    act(() => vi.advanceTimersByTime(300_000));
    expect(refreshes()).toBe(2);
  });

  it('does not poll a hidden tab and catches up when it is shown again', () => {
    const { types } = setup();
    const refreshes = () => types().filter((t) => t === remoteDataChanged.type).length;
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    act(() => vi.advanceTimersByTime(POLL_DISCONNECTED_MS * 5));
    expect(refreshes()).toBe(0);
    visibility.mockReturnValue('visible');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    act(() => vi.advanceTimersByTime(500));
    expect(refreshes()).toBe(1);
  });

  it('asks the server for everything missed after a reconnection', () => {
    const { types } = setup();
    act(() => listener({ event: 'connected' }));
    act(() => vi.advanceTimersByTime(500));
    expect(types().some((t) => t === remoteDataChanged.type)).toBe(false);
    act(() => listener({ event: 'disconnected' }));
    act(() => listener({ event: 'connected' }));
    act(() => vi.advanceTimersByTime(500));
    expect(types().some((t) => t === remoteDataChanged.type)).toBe(true);
    expect(types()).toContain('inbox/inboxChanged');
  });
});
