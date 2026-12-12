import { defineConfig, devices } from '@playwright/test';

const API_PORT = process.env.E2E_API_PORT || '8001';
const WEB_PORT = process.env.E2E_WEB_PORT || '5174';
// Uses the locally installed Microsoft Edge (Chromium) by default; set
// E2E_BROWSER_CHANNEL="" to use Playwright's bundled Chromium instead.
const channel = process.env.E2E_BROWSER_CHANNEL ?? 'msedge';

export default defineConfig({
  testDir: './e2e',
  globalTeardown: './e2e/global-teardown.mjs',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // The journeys test the product, not its animations: no 2.3-second intro on each of their page
    // loads. premium-experience.spec.js turns motion back on.
    contextOptions: { reducedMotion: 'reduce' },
    ...(channel ? { channel } : {}),
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, ...(channel ? { channel } : {}) } },
  ],
  webServer: [
    {
      command: 'node e2e/start-backend.mjs',
      url: `http://127.0.0.1:${API_PORT}/api/v1/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { E2E_API_PORT: API_PORT, E2E_WEB_PORT: WEB_PORT },
    },
    {
      // --bypass-lock: allowed to run next to your own `npm run dev` (different port).
      command: `npx vite --port ${WEB_PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { VITE_API_PROXY_TARGET: `http://127.0.0.1:${API_PORT}`, VITE_DEV_PORT: WEB_PORT },
    },
  ],
});
