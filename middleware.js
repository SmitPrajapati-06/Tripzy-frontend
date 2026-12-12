import { ipAddress, rewrite } from '@vercel/functions';

/**
 * Runs on Vercel only: passes /api/* on to the backend's Vercel project, so the browser sees
 * one site and the sign-in cookie works everywhere (Safari blocks cookies from other sites).
 *
 * Environment variables of the FRONTEND project (neither reaches the browser):
 *   BACKEND_ORIGIN  the backend project's address, e.g. https://tripzy-api.vercel.app
 *   PROXY_SECRET    the same value as in the backend project: lets it believe the visitor's
 *                   address, which its rate limits need
 */
export const config = { matcher: '/api/:path*' };

export default function middleware(request) {
  const { BACKEND_ORIGIN, PROXY_SECRET } = process.env;
  if (!/^https:\/\/[^/]+\/?$/.test(BACKEND_ORIGIN ?? '')) {
    return Response.json(
      { error: { code: 'backend_not_configured', message: 'Tripzy is being set up. Please try again later.', details: [] } },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
  const { pathname, search } = new URL(request.url);
  const headers = new Headers(request.headers);
  // Whatever the visitor claims about themselves is replaced.
  headers.delete('x-tripzy-proxy-secret');
  headers.delete('x-tripzy-client-ip');
  const ip = ipAddress(request);
  if (PROXY_SECRET && ip) {
    headers.set('x-tripzy-proxy-secret', PROXY_SECRET);
    headers.set('x-tripzy-client-ip', ip);
  }
  return rewrite(new URL(pathname + search, BACKEND_ORIGIN), { request: { headers } });
}
