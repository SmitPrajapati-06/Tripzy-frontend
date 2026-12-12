import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { notificationService } from '../services/notificationService';
import { realtime } from '../services/realtimeClient';
import { fetchUnreadCount, inboxChanged } from '../features/notifications/inboxSlice';
import { remoteDataChanged } from '../features/realtime/realtimeActions';
import { tripAccessLost } from '../features/trips/tripsSlice';
import { usePolling } from './usePolling';

export const CHECK_MS = 10_000; // without a live connection: has anything changed?
export const POLL_DISCONNECTED_MS = 60_000;
export const POLL_CONNECTED_MS = 300_000; // only a safety net
const DEBOUNCE_MS = 400;

/** Turns bursts of events into one round of "refetch what's on screen". */
export function createRefresher(store, { delay = DEBOUNCE_MS } = {}) {
  const fresh = () => ({ trips: new Set(), others: false, inbox: false, lost: new Set(), everything: false });
  let pending = fresh();
  let timer = null;

  const flush = () => {
    timer = null;
    const { trips, others, inbox, lost, everything } = pending;
    pending = fresh();
    lost.forEach((id) => {
      // Not while this tab is the one deleting it: that page finishes first.
      const { status, error } = store.getState().trips.details[id] ?? {};
      if (status !== 'deleted' && !(status === 'failed' && error?.status === 404)) store.dispatch(tripAccessLost(id));
    });
    if (inbox || everything) store.dispatch(inboxChanged());
    if (trips.size || others || everything) {
      store.dispatch(
        remoteDataChanged({ tripIds: [...trips], others: others || everything, except: everything ? [] : realtime.subscribedTrips() }),
      );
    }
  };
  const schedule = () => {
    timer ??= setTimeout(flush, delay);
  };

  return {
    handle({ event, data }) {
      if (event === 'connected' || event === 'disconnected') return;
      if (event === 'resync') pending.everything = true;
      else if (event.startsWith('notification.')) pending.inbox = true;
      else if (data?.trip_id) {
        pending.trips.add(data.trip_id);
        if (event === 'trip.updated' && ['access_lost', 'deleted'].includes(data.change)) pending.lost.add(data.trip_id);
      } else pending.others = true; // dashboard.summary.updated, invitation.updated
      schedule();
    },
    everything() {
      pending.everything = true;
      schedule();
    },
    cancel() {
      clearTimeout(timer);
      timer = null;
      pending = fresh();
    },
  };
}

/**
 * Without a live connection: ask the server for a fingerprint of each trip and of the inbox,
 * and turn the differences into the events a live connection would have brought.
 */
export function createChangeChecker(onEvent, load = notificationService.updates) {
  let last = null;
  let busy = false;
  let stopped = false;
  return {
    async check() {
      if (busy || stopped) return;
      busy = true;
      try {
        const now = await load();
        if (stopped) return;
        const before = last;
        last = now;
        if (!before) return;
        if (now.inbox !== before.inbox) onEvent({ event: 'notification.created', data: {} });
        const ids = new Set([...Object.keys(before.trips), ...Object.keys(now.trips)]);
        ids.forEach((id) => {
          if (now.trips[id] === before.trips[id]) return;
          if (!now.trips[id]) onEvent({ event: 'trip.updated', data: { trip_id: id, change: 'access_lost' } });
          else onEvent({ event: 'trip.updated', data: { trip_id: id } });
          onEvent({ event: 'dashboard.summary.updated', data: {} });
        });
      } catch {
        // Offline or busy: the next check compares with the same snapshot, so nothing is missed.
      } finally {
        busy = false;
      }
    },
    stop() {
      stopped = true;
    },
  };
}

/** Keep the signed-in area up to date. Used once, by the app layout. */
export function useRealtime() {
  const store = useStore();
  const dispatch = useDispatch();
  const token = useSelector((state) => state.auth.accessToken);
  const signedIn = Boolean(token);
  const [connected, setConnected] = useState(false);
  const refresher = useMemo(() => createRefresher(store), [store]);

  useEffect(() => {
    if (!signedIn) return undefined;
    let connections = 0;
    const off = realtime.onEvent((message) => {
      if (message.event === 'connected') {
        setConnected(true);
        connections += 1;
        // After a gap we may have missed anything: ask the server.
        if (connections > 1) refresher.everything();
        else dispatch(fetchUnreadCount());
      } else if (message.event === 'disconnected') {
        setConnected(false);
      }
      refresher.handle(message);
    });
    realtime.start(store.getState().auth.accessToken);
    return () => {
      off();
      realtime.stop();
      refresher.cancel();
      setConnected(false);
    };
  }, [signedIn, store, dispatch, refresher]);

  useEffect(() => {
    if (token) realtime.setToken(token);
  }, [token]);

  const checker = useRef(null);
  const wasConnected = useRef(false);
  useEffect(() => {
    if (!signedIn) wasConnected.current = false;
    if (connected) wasConnected.current = true;
    if (!signedIn || connected) return undefined;
    const current = createChangeChecker(refresher.handle);
    checker.current = current;
    // The first check says what "unchanged" means, so it goes out together with the page's own
    // requests: a change made in between would otherwise be missed. After losing a connection
    // there's no telling when it stopped delivering, so everything on screen is read again too.
    const lost = wasConnected.current;
    wasConnected.current = false;
    let live = true;
    const first = setTimeout(async () => {
      await current.check();
      if (lost && live) refresher.everything();
    }, lost ? 1500 : 0);
    return () => {
      live = false;
      clearTimeout(first);
      current.stop();
    };
  }, [signedIn, connected, refresher]);
  usePolling(() => checker.current?.check(), CHECK_MS, { enabled: signedIn && !connected });
  usePolling(() => refresher.everything(), connected ? POLL_CONNECTED_MS : POLL_DISCONNECTED_MS, { enabled: signedIn });
  return connected;
}

/** Receive a trip's own live updates while it is open. */
export function useTripUpdates(tripId) {
  useEffect(() => (tripId ? realtime.subscribe(tripId) : undefined), [tripId]);
}
