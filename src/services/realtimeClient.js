import { API_BASE_URL, refreshSession } from './apiClient';

/*
 * The WebSocket connection to /api/v1/ws.
 *
 * - Signs in with the first message (the access token is never put in the URL)
 *   and again whenever the token is refreshed.
 * - Reconnects with growing, jittered delays; re-subscribes to the open trip.
 * - Drops events it has already seen (by id).
 * - Events only say that something changed. Data always comes from the REST API.
 */

/*
 * VITE_REALTIME=off        no live connection: useRealtime checks for changes every few seconds.
 * VITE_REALTIME_URL=wss:…  the API's own address, where /api is forwarded by a proxy that can't carry WebSockets.
 */
const ENABLED = import.meta.env.VITE_REALTIME !== 'off';

const PING_MS = 25_000;
const SILENCE_MS = 60_000; // no message for this long (pongs included): the connection is dead
const MAX_DELAY_MS = 30_000;
const REMEMBERED_IDS = 300;
const CONTROL = new Set(['ready', 'pong', 'subscribed', 'unsubscribed', 'error']);

export function socketUrl(base = API_BASE_URL, location = window.location, override = import.meta.env.VITE_REALTIME_URL) {
  if (override) return override;
  const url = new URL(`${base.replace(/\/$/, '')}/ws`, location.href);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
}

export function createRealtimeClient({ renewSession = refreshSession, enabled = ENABLED } = {}) {
  let socket = null;
  let token = null;
  let running = false;
  let ready = false;
  let refused = false; // the server doesn't accept this origin: polling only
  let attempts = 0;
  let retryTimer = null;
  let pingTimer = null;
  let lastMessageAt = 0;
  let seen = new Set();
  const trips = new Map(); // trip id -> number of open views
  const listeners = new Set();

  const emit = (message) => listeners.forEach((listener) => listener(message));
  const send = (message) => {
    if (socket?.readyState === 1) socket.send(JSON.stringify(message));
  };

  const setReady = (value) => {
    if (ready === value) return;
    ready = value;
    emit({ event: value ? 'connected' : 'disconnected', data: {} });
  };

  const scheduleReconnect = () => {
    if (!running || refused || retryTimer) return;
    const delay = Math.min(MAX_DELAY_MS, 1000 * 2 ** attempts) * (0.75 + Math.random() / 2);
    attempts += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      open();
    }, delay);
  };

  const onMessage = (raw) => {
    lastMessageAt = Date.now();
    let message;
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }
    if (message.event === 'ready') {
      attempts = 0;
      trips.forEach((_, tripId) => send({ action: 'subscribe', trip_id: tripId }));
      setReady(true);
      return;
    }
    if (CONTROL.has(message.event)) return;
    if (message.id) {
      if (seen.has(message.id)) return;
      seen.add(message.id);
      if (seen.size > REMEMBERED_IDS) seen = new Set([...seen].slice(-REMEMBERED_IDS / 2));
    }
    emit(message);
  };

  /** The session ended or the access token expired: renew it, then reconnect. */
  const renewAndReconnect = async () => {
    if (document.visibilityState === 'hidden') {
      // Don't keep a session alive from a tab nobody is looking at.
      document.addEventListener('visibilitychange', () => running && renewAndReconnect(), { once: true });
      return;
    }
    try {
      const data = await renewSession();
      if (data?.access_token) token = data.access_token;
    } catch {
      // Really signed out, or offline: the next API call finds out; keep trying slowly meanwhile.
    }
    scheduleReconnect();
  };

  const closed = (current, code) => {
    if (socket !== current) return;
    socket = null;
    clearInterval(pingTimer);
    setReady(false);
    if (!running) return;
    if (code === 4403) refused = true;
    else if (code === 4401) renewAndReconnect();
    else scheduleReconnect();
  };

  function open() {
    if (!running || socket || refused || !token) return;
    let current;
    try {
      current = new WebSocket(socketUrl());
    } catch {
      scheduleReconnect();
      return;
    }
    socket = current;
    current.onopen = () => {
      lastMessageAt = Date.now();
      send({ action: 'auth', token });
    };
    current.onmessage = (event) => socket === current && onMessage(event.data);
    current.onclose = (event) => closed(current, event.code);
    clearInterval(pingTimer);
    pingTimer = setInterval(() => {
      if (current.readyState === 1 && Date.now() - lastMessageAt > SILENCE_MS) {
        current.close();
        closed(current, 1006);
      } else {
        send({ action: 'ping' });
      }
    }, PING_MS);
  }

  const reconnectNow = () => {
    if (!running || socket) return;
    clearTimeout(retryTimer);
    retryTimer = null;
    attempts = 0;
    open();
  };

  return {
    start(accessToken) {
      if (!enabled) return;
      token = accessToken;
      running = true;
      refused = false;
      window.addEventListener('online', reconnectNow);
      open();
    },
    stop() {
      running = false;
      token = null;
      attempts = 0;
      seen = new Set();
      clearTimeout(retryTimer);
      retryTimer = null;
      clearInterval(pingTimer);
      window.removeEventListener('online', reconnectNow);
      const current = socket;
      socket = null;
      current?.close();
      setReady(false);
    },
    /** A refreshed access token: prove it on the open socket so it isn't closed at expiry. */
    setToken(accessToken) {
      if (!accessToken || accessToken === token) return;
      token = accessToken;
      if (ready) send({ action: 'auth', token });
      else if (running) reconnectNow();
    },
    subscribe(tripId) {
      trips.set(tripId, (trips.get(tripId) ?? 0) + 1);
      if (ready) send({ action: 'subscribe', trip_id: tripId });
      return () => {
        const left = (trips.get(tripId) ?? 1) - 1;
        if (left > 0) {
          trips.set(tripId, left);
        } else {
          trips.delete(tripId);
          if (ready) send({ action: 'unsubscribe', trip_id: tripId });
        }
      };
    },
    /** Trips whose own events arrive on this connection. */
    isSubscribed: (tripId) => trips.has(tripId),
    subscribedTrips: () => [...trips.keys()],
    onEvent(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    isConnected: () => ready,
  };
}

export const realtime = createRealtimeClient();
