import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRealtimeClient, socketUrl } from './realtimeClient';

class FakeSocket {
  static all = [];
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.sent = [];
    FakeSocket.all.push(this);
  }
  send(text) {
    this.sent.push(JSON.parse(text));
  }
  close() {
    this.readyState = 3;
  }
  open() {
    this.readyState = 1;
    this.onopen();
  }
  receive(message) {
    this.onmessage({ data: JSON.stringify(message) });
  }
  drop(code = 1006) {
    this.readyState = 3;
    this.onclose({ code });
  }
}
const last = () => FakeSocket.all.at(-1);
const connect = () => {
  last().open();
  last().receive({ event: 'ready', data: {} });
};

let client;
let events;
let renewSession;
beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
  vi.stubGlobal('WebSocket', FakeSocket);
  renewSession = vi.fn().mockResolvedValue({ access_token: 'tok-2' });
  client = createRealtimeClient({ renewSession });
  events = [];
  client.onEvent((m) => events.push(m.event));
});
afterEach(() => {
  client.stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('realtime client', () => {
  it('uses wss on https and never puts the token in the URL', () => {
    expect(socketUrl('/api/v1', { href: 'https://tripzy.example/x' })).toBe('wss://tripzy.example/api/v1/ws');
    client.start('secret-token');
    expect(last().url).not.toContain('secret-token');
    last().open();
    expect(last().sent).toEqual([{ action: 'auth', token: 'secret-token' }]);
  });

  it('is only connected once the server accepted the sign-in', () => {
    client.start('t');
    last().open();
    expect(client.isConnected()).toBe(false);
    last().receive({ event: 'ready' });
    expect(client.isConnected()).toBe(true);
    expect(events).toEqual(['connected']);
  });

  it('delivers an event once and ignores junk', () => {
    client.start('t');
    connect();
    last().receive({ id: 'e1', event: 'notification.created', data: {} });
    last().receive({ id: 'e1', event: 'notification.created', data: {} });
    last().receive({ event: 'pong' });
    last().onmessage({ data: 'not json' });
    expect(events).toEqual(['connected', 'notification.created']);
  });

  it('reconnects with growing delays and re-subscribes to the open trip', () => {
    client.subscribe('trip-1');
    client.start('t');
    connect();
    expect(last().sent).toContainEqual({ action: 'subscribe', trip_id: 'trip-1' });
    last().drop();
    expect(client.isConnected()).toBe(false);
    vi.advanceTimersByTime(1300);
    expect(FakeSocket.all).toHaveLength(2);
    last().drop();
    vi.advanceTimersByTime(1400);
    expect(FakeSocket.all).toHaveLength(2); // the second wait is at least 1.5 s
    vi.advanceTimersByTime(1200);
    expect(FakeSocket.all).toHaveLength(3);
    connect();
    expect(last().sent).toContainEqual({ action: 'subscribe', trip_id: 'trip-1' });
    expect(events).toEqual(['connected', 'disconnected', 'connected']);
  });

  it('renews an expired session before reconnecting', async () => {
    client.start('tok-1');
    connect();
    last().drop(4401);
    await vi.advanceTimersByTimeAsync(1500);
    expect(renewSession).toHaveBeenCalledTimes(1);
    last().open();
    expect(last().sent[0]).toEqual({ action: 'auth', token: 'tok-2' });
  });

  it('gives up when the origin is refused, and after stop()', () => {
    client.start('t');
    last().open();
    last().drop(4403);
    vi.advanceTimersByTime(120_000);
    expect(FakeSocket.all).toHaveLength(1);
    client.stop();
    client.start('t');
    connect();
    client.stop();
    vi.advanceTimersByTime(120_000);
    expect(FakeSocket.all).toHaveLength(2);
    expect(client.isConnected()).toBe(false);
  });

  it('notices a dead connection', () => {
    client.start('t');
    connect();
    vi.advanceTimersByTime(80_000);
    expect(FakeSocket.all.length).toBeGreaterThan(1);
  });

  it('sends a refreshed token on the open connection', () => {
    client.start('a');
    connect();
    client.setToken('b');
    expect(last().sent.at(-1)).toEqual({ action: 'auth', token: 'b' });
  });

  it('unsubscribes only when the last view closes', () => {
    client.start('t');
    connect();
    const [x, y] = [client.subscribe('a'), client.subscribe('a')];
    x();
    expect(client.isSubscribed('a')).toBe(true);
    y();
    expect(client.isSubscribed('a')).toBe(false);
    expect(last().sent.at(-1)).toEqual({ action: 'unsubscribe', trip_id: 'a' });
  });
});
