import { afterEach, describe, expect, it, vi } from 'vitest';
import middleware from '../../middleware';
import vercel from '../../vercel.json';

const call = (headers = {}) => middleware(new Request('https://tripzy.example/api/v1/trips?page=2', { headers }));
const sent = (response, name) => response.headers.get(`x-middleware-request-${name}`);
afterEach(() => vi.unstubAllEnvs());

describe('the proxy to the backend', () => {
  it('passes the request on, with the visitor’s real address', () => {
    vi.stubEnv('BACKEND_ORIGIN', 'https://api.example');
    vi.stubEnv('PROXY_SECRET', 'secret');
    const response = call({ 'x-real-ip': '203.0.113.9', authorization: 'Bearer t' });
    expect(response.headers.get('x-middleware-rewrite')).toBe('https://api.example/api/v1/trips?page=2');
    expect(sent(response, 'x-tripzy-client-ip')).toBe('203.0.113.9');
    expect(sent(response, 'x-tripzy-proxy-secret')).toBe('secret');
    expect(sent(response, 'authorization')).toBe('Bearer t');
  });

  it('never passes on what a visitor claims about their own address', () => {
    vi.stubEnv('BACKEND_ORIGIN', 'https://api.example');
    const response = call({ 'x-tripzy-client-ip': '1.1.1.1', 'x-tripzy-proxy-secret': 'guess' });
    expect(sent(response, 'x-tripzy-client-ip')).toBeNull();
    expect(sent(response, 'x-tripzy-proxy-secret')).toBeNull();
  });

  it.each([undefined, '', 'http://api.example', 'api.example'])('says so when it has no backend (%s)', async (origin) => {
    vi.stubEnv('BACKEND_ORIGIN', origin);
    const response = call();
    expect(response.status).toBe(503);
    expect((await response.json()).error.code).toBe('backend_not_configured');
  });
});

describe('vercel.json', () => {
  const page = new RegExp(`^${vercel.rewrites[0].source}$`);
  it.each(['/', '/login', '/trips/123/expenses/new', '/invite', '/reset-password'])('opens %s directly', (path) => expect(path).toMatch(page));
  // A missing file must be a 404, not a web page pretending to be a script.
  it.each(['/api/v1/trips', '/assets/gone.js', '/brand/gone.png'])('leaves %s alone', (path) => expect(path).not.toMatch(page));
});
