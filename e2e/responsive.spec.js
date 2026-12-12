import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { waitForLink } from './mailbox.js';

const shotsDir = join(dirname(fileURLToPath(import.meta.url)), '.tmp', 'screens');
mkdirSync(shotsDir, { recursive: true });

const VIEWPORTS = [
  { name: 'phone-small', width: 320, height: 568 },
  { name: 'phone-360', width: 360, height: 800 },
  { name: 'phone', width: 375, height: 667 },
  { name: 'phone-390', width: 390, height: 844 },
  { name: 'phone-large', width: 430, height: 932 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'tablet-landscape', width: 1024, height: 768 },
  { name: 'laptop', width: 1366, height: 768 },
  { name: 'laptop-large', width: 1440, height: 900 },
  { name: 'desktop', width: 1920, height: 1080 },
  { name: 'large-monitor', width: 2560, height: 1440 },
];

const PUBLIC_PAGES = ['/login', '/register', '/forgot-password', '/check-email', '/verify-email', '/reset-password?token=' + 'x'.repeat(43)];
const APP_PAGES = ['/dashboard', '/profile', '/profile/edit', '/profile/avatar', '/profile/password', '/profile/notifications', '/profile/activity', '/notifications'];
const PASSWORD = 'Sup3r$ecret!';

async function assertNoHorizontalScroll(page, label) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `${label} overflows horizontally`).toBeLessThanOrEqual(innerWidth);
}

const slug = (path) =>
  path.split('?')[0].replace(/[0-9a-f]{8}-[0-9a-f-]{27}/, 'id').replace(/\//g, '_').replace(/^_/, '') || 'root';

test('public screens have no horizontal overflow at any size', async ({ page }) => {
  test.setTimeout(180_000);
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const path of PUBLIC_PAGES) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await assertNoHorizontalScroll(page, `${path} @ ${vp.name}`);
      await page.screenshot({ path: join(shotsDir, `${vp.name}-${slug(path)}.png`), fullPage: true });
    }
  }
});

test('signed-in screens are responsive with the right navigation', async ({ page }) => {
  test.setTimeout(900_000);
  const email = `resp.${Date.now()}@example.com`;
  const register = await page.request.post('/api/v1/auth/register', {
    data: { full_name: 'Jordan Avery Kingsley-Montgomery', email, password: PASSWORD, confirm_password: PASSWORD },
  });
  expect(register.status()).toBe(201);
  const link = await waitForLink({ to: email, subject: 'verify', path: '/verify-email' });
  const token = new URL(link).searchParams.get('token');
  expect((await page.request.post('/api/v1/auth/verify-email', { data: { token } })).status()).toBe(200);

  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // A trip with long text, so the trip screens are checked with real content.
  const accessToken = await page.evaluate(async () => {
    const r = await fetch('/api/v1/auth/refresh', { method: 'POST', headers: { 'X-Tripzy-Client': 'web' }, credentials: 'include' });
    return (await r.json()).access_token;
  });
  const created = await page.request.post('/api/v1/trips', {
    headers: { Authorization: `Bearer ${accessToken}` },
    data: {
      name: 'Monsoon Backpacking Expedition Across the Western Ghats',
      destination: 'Munnar, Kodaikanal and Coorg, South India',
      description: 'Waterfalls, tea estates and a lot of rain.',
      cover_id: 'cover-mountains',
      start_date: '2031-07-01',
      end_date: '2031-07-21',
      estimated_budget: '1234567.89',
    },
  });
  expect(created.status()).toBe(201);
  const tripId = (await created.json()).id;
  const pages = [...APP_PAGES, '/trips', '/trips/new', '/trips/archived', `/trips/${tripId}`, `/trips/${tripId}/edit`, `/trips/${tripId}/activity`, `/trips/${tripId}/reports`, `/trips/${tripId}/settings`, `/trips/${tripId}/members`, `/trips/${tripId}/expenses`, `/trips/${tripId}/expenses/new`, `/trips/${tripId}/settlements`];

  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const path of pages) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await expect(page.locator('main h1').first()).toBeVisible();
      await assertNoHorizontalScroll(page, `${path} @ ${vp.name}`);
      const navs = page.getByRole('navigation', { name: 'Main' });
      // Bottom tab bar below md (768px), header navigation from md up.
      if (vp.width < 768) await expect(navs.last()).toBeVisible();
      else await expect(navs.first()).toBeVisible();
      await page.screenshot({ path: join(shotsDir, `${vp.name}-${slug(path)}.png`), fullPage: true });
    }
  }

  // Dialog sizing on the smallest phone.
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Log out' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box.width).toBeLessThanOrEqual(320);
  await page.screenshot({ path: join(shotsDir, 'phone-small-logout-dialog.png') });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('brand assets (favicon, manifest, logo) are served and linked', async ({ page, request }) => {
  for (const [path, type] of [
    ['/favicon.ico', 'image/'],
    ['/favicon.svg', 'image/svg+xml'],
    ['/apple-touch-icon.png', 'image/png'],
    ['/site.webmanifest', ''],
    ['/brand/tripzy-mark.svg', 'image/svg+xml'],
    ['/brand/tripzy-logo.webp', 'image/webp'],
    ['/brand/tripzy-logo.png', 'image/png'],
    ['/og-image.jpg', 'image/jpeg'],
  ]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
    expect(res.headers()['content-type'] ?? '', path).toContain(type);
  }
  const manifest = await (await request.get('/site.webmanifest')).json();
  expect(manifest.icons.map((i) => i.src)).toEqual(['/icon-192.png', '/icon-512.png', '/icon-maskable-512.png']);

  await page.goto('/login');
  await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute('href', '/favicon.svg');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/site.webmanifest');
  const mark = page.locator('img[src="/brand/tripzy-mark.svg"]').first();
  await expect(mark).toBeVisible();
  expect(await mark.evaluate((img) => img.naturalWidth > 0)).toBe(true);
});
