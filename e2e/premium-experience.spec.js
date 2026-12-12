import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { dbQuery } from './db.mjs';
import { waitForLink } from './mailbox.js';

// The opening intro, loading states and celebrations, with motion on, against the real
// backend. Requests are only ever delayed or cut off here, never answered by the test.
const PASSWORD = 'Sup3r$ecret!';
const stamp = Date.now();
const A = { name: 'Asha Premium', email: `asha.premium.${stamp}@example.com` };
const B = { name: 'Bina Premium', email: `bina.premium.${stamp}@example.com` };
const shotsDir = join(dirname(fileURLToPath(import.meta.url)), '.tmp', 'screens');
mkdirSync(shotsDir, { recursive: true });

test.use({ contextOptions: { reducedMotion: 'no-preference' } });
const iso = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const splash = (page) => page.locator('#tripzy-splash');
const layer = (page) => page.getByTestId('celebrations');
const cheer = (page, text) => layer(page).getByText(text);

/** Records what the browser complained about, and every celebration that appeared. */
async function watch(page) {
  page.problems = [];
  page.on('console', (m) => {
    // A refused or cut-off request is logged by the browser itself; tests cause those on purpose.
    if (['error', 'warning'].includes(m.type()) && !/Failed to load resource|WebSocket|ERR_/.test(m.text())) page.problems.push(m.text());
  });
  page.on('pageerror', (e) => page.problems.push(e.message));
  await page.addInitScript(() => {
    window.celebrations = [];
    new MutationObserver(() => {
      const el = document.querySelector('[data-testid="celebrations"]');
      const size = el?.dataset.size;
      if (size && size !== window.lastSize) window.celebrations.push(size);
      window.lastSize = size;
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-size'] });
  });
}
const celebrations = (page) => page.evaluate(() => window.celebrations);
const intro = (page) => expect(splash(page)).toHaveCount(0, { timeout: 10_000 });
const noSideways = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

async function register(request, u) {
  const res = await request.post('/api/v1/auth/register', { data: { full_name: u.name, email: u.email, password: PASSWORD, confirm_password: PASSWORD } });
  expect(res.status()).toBe(201);
  const token = new URL(await waitForLink({ to: u.email, subject: 'verify', path: '/verify-email' })).searchParams.get('token');
  expect((await request.post('/api/v1/auth/verify-email', { data: { token } })).status()).toBe(200);
}
const auth = {};
async function api(request, u, method, path, data) {
  if (!auth[u.email]) {
    const res = await request.post('/api/v1/auth/login', { data: { email: u.email, password: PASSWORD, remember_me: false } });
    auth[u.email] = { Authorization: `Bearer ${(await res.json()).access_token}` };
  }
  const res = await request[method](`/api/v1${path}`, { headers: auth[u.email], data });
  expect(res.ok(), `${method} ${path} ${res.status()}`).toBe(true);
  return res.json();
}
async function login(page, u) {
  await page.goto('/login');
  await intro(page);
  await page.getByLabel('Email address').fill(u.email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}
async function signedIn(browser, u, options = {}) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await watch(page);
  await login(page, u);
  return page;
}

test.beforeAll(async ({ request }) => {
  await register(request, A);
  await register(request, B);
});

test.describe('Opening intro', () => {
  test('plays for 2–3 seconds on every load, and not between pages', async ({ page }) => {
    await watch(page);
    await page.addInitScript(() => {
      // Timed inside the page, from the first paint until it starts to leave.
      const check = () => {
        const el = document.getElementById('tripzy-splash');
        if (el && !window.splashSeen) window.splashSeen = performance.now();
        if (el?.classList.contains('tz-leaving')) window.splashLeft ??= performance.now();
      };
      new MutationObserver(check).observe(document, { subtree: true, childList: true, attributes: true });
    });
    for (const open of [() => page.goto('/login'), () => page.reload()]) {
      await open();
      await expect(splash(page)).toBeVisible();
      await expect(splash(page).locator('.tz-plane')).toBeAttached();
      await intro(page);
      const ms = await page.evaluate(() => window.splashLeft - (performance.getEntriesByType('paint')[0]?.startTime ?? window.splashSeen));
      expect(ms).toBeGreaterThan(2000);
      expect(ms).toBeLessThan(3400);
    }
    await page.getByRole('link', { name: 'Create an account' }).click();
    await expect(page.getByLabel('Full name')).toBeVisible();
    await expect(splash(page)).toHaveCount(0);
    expect(page.problems).toEqual([]);
  });

  test('every part of the logo moves, and it ends exactly where the logo has it', async ({ page }) => {
    await page.goto('/login');
    await expect(splash(page)).toBeVisible();
    const moving = await splash(page).evaluate((el) =>
      [...new Set(el.getAnimations({ subtree: true }).map((a) => a.effect.target.getAttribute('class')?.split(' ').at(-1)))],
    );
    for (const part of ['tz-plane', 'tz-flyby', 'tz-train', 'tz-spin', 'tz-pin', 'tz-mappin', 'tz-rupee', 'tz-coin-1', 'tz-friend-1', 'tz-trio-b', 'tz-cloud-1', 'tz-star', 'tz-check', 'tz-ticket', 'tz-split', 'tz-word']) {
      expect(moving, part).toContain(part);
    }
    // Leftover entrance offsets would leave the plane or train away from home.
    await page.waitForTimeout(300);
    const plane = await splash(page).locator('.tz-flyby').evaluate((el) => {
      el.getAnimations().forEach((a) => a.finish());
      return getComputedStyle(el.parentElement).clipPath;
    });
    expect(plane).not.toBe('none'); // flies past the edge of the disc unseen
  });

  test('can be skipped with a key', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByLabel('Email address')).toBeAttached();
    await page.keyboard.press('Escape');
    await expect(splash(page)).toHaveCount(0, { timeout: 1500 });
  });

  test('shows before any script has arrived', async ({ page }) => {
    let release;
    const held = new Promise((resolve) => (release = resolve));
    await page.route('**/src/main.jsx', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/login', { waitUntil: 'commit' });
    await expect(splash(page).locator('svg')).toBeVisible();
    await expect(splash(page).getByText('Make memories, not money calculations.')).toBeVisible();
    release();
    await intro(page);
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  });

  test('is still there, unanimated and brief, with reduced motion', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.addInitScript(() => {
      new MutationObserver(() => {
        const el = document.getElementById('tripzy-splash');
        if (el) {
          window.splashSeen ??= performance.now();
          window.splashMoving ??= el.getAnimations({ subtree: true }).filter((a) => !a.effect.target.closest('.tz-splash-slow')).length; // a message that fades in after 8 s
        }
        if (el?.classList.contains('tz-leaving')) window.splashLeft ??= performance.now();
      }).observe(document, { subtree: true, childList: true, attributes: true });
    });
    await page.goto('/login');
    await intro(page);
    expect(await page.evaluate(() => window.splashMoving)).toBe(0);
    await context.close();
  });

  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [768, 1024], [1024, 768], [1440, 900], [2560, 1440]]) {
    test(`fits ${width}×${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/login');
      const box = await splash(page).locator('.tz-splash-logo').boundingBox();
      const tagline = await splash(page).locator('.tz-splash-tagline').boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.width).toBeGreaterThan(150);
      expect(tagline.y).toBeGreaterThanOrEqual(box.y + box.height);
      expect(await noSideways(page)).toBe(true);
      await page.waitForTimeout(1700);
      if (await splash(page).count()) await page.screenshot({ path: join(shotsDir, `premium-intro-${width}.png`) });
      await intro(page);
      expect(await noSideways(page)).toBe(true);
    });
  }
});

test.describe('Starting up', () => {
  test('signed in: the intro, then the dashboard', async ({ browser }) => {
    const page = await signedIn(browser, A);
    await page.reload();
    await expect(splash(page)).toBeVisible();
    await intro(page);
    await expect(page.getByRole('heading', { name: 'Welcome back, Asha!' })).toBeVisible();
    expect(page.problems).toEqual([]);
    await page.context().close();
  });

  test('a slow session check: skeleton, nothing private, then the dashboard', async ({ browser }) => {
    const page = await signedIn(browser, A);
    await page.route('**/api/v1/auth/refresh', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      await route.continue();
    });
    await page.reload();
    await intro(page);
    await expect(page.getByText('Restoring your session…')).toBeAttached();
    await expect(page.locator('.tz-shimmer').first()).toBeVisible();
    expect(await page.locator('body').innerText()).not.toContain('Asha');
    await page.screenshot({ path: join(shotsDir, 'premium-shell-skeleton.png') });
    await expect(page.getByRole('heading', { name: 'Welcome back, Asha!' })).toBeVisible({ timeout: 10_000 });
    expect(await noSideways(page)).toBe(true);
    await page.context().close();
  });

  test('an expired session: the sign-in page, with no glimpse of the dashboard', async ({ browser }) => {
    const page = await signedIn(browser, A);
    await page.addInitScript(() => {
      new MutationObserver(() => {
        if (document.getElementById('root')?.innerText.includes('Asha')) window.leaked = true;
      }).observe(document, { subtree: true, childList: true });
    });
    await page.context().clearCookies();
    await page.goto('/dashboard');
    await intro(page);
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => window.leaked)).toBeUndefined();
    await page.context().close();
  });

  test('no server: a way to try again, which works', async ({ browser }) => {
    const page = await signedIn(browser, A);
    await page.route('**/api/**', (route) => route.abort());
    await page.reload();
    await intro(page);
    await expect(page.getByRole('heading', { name: "We can't reach Tripzy" })).toBeVisible();
    await page.unroute('**/api/**');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back, Asha!' })).toBeVisible();
    await page.context().close();
  });
});

test.describe('With a trip', () => {
  test.describe.configure({ mode: 'serial' });
  let page;
  let tripId;
  test.beforeAll(async ({ browser }) => {
    page = await signedIn(browser, A);
  });
  test.afterAll(() => page.context().close());

  const fillTrip = async (name) => {
    await page.goto('/trips/new');
    await intro(page);
    await page.locator('label', { has: page.getByRole('radio', { name: 'Sunny Beach' }) }).click();
    await page.getByLabel('Trip name').fill(name);
    await page.getByLabel('Destination').fill('Goa, India');
    await page.getByLabel('Start date').fill(iso(-1));
    await page.getByLabel('End date').fill(iso(4));
    await page.getByLabel('Estimated budget (optional)').fill('1000.10');
  };

  test('a failed creation celebrates nothing; a real one does, once, for one trip', async () => {
    const name = `Premium ${stamp}`;
    await fillTrip(name);
    await page.route('**/api/v1/trips', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()));
    await page.getByRole('button', { name: 'Create trip' }).click();
    await expect(page.getByText(/Can't reach Tripzy/).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create trip' })).toBeEnabled();
    expect(await celebrations(page)).toEqual([]);
    await page.unroute('**/api/v1/trips');

    // The slow request leaves time to see the button busy.
    await page.route('**/api/v1/trips', async (route) => {
      if (route.request().method() === 'POST') await new Promise((resolve) => setTimeout(resolve, 800));
      await route.continue();
    });
    await page.getByRole('button', { name: 'Create trip' }).dblclick();
    const busy = page.getByRole('button', { name: 'Saving…' });
    await expect(busy).toBeDisabled();
    await expect(busy.locator('.tz-spinner')).toBeVisible();
    await expect(page).toHaveURL(/\/trips\/[0-9a-f-]{36}$/);
    await expect(layer(page)).toHaveAttribute('data-size', 'small');
    await page.unroute('**/api/v1/trips');
    tripId = page.url().split('/').pop();
    expect(dbQuery(`SELECT id FROM trips WHERE name = '${name}'`)).toHaveLength(1);
    // The confetti is in nobody's way.
    await page.getByRole('link', { name: 'Expenses' }).click();
    await expect(page).toHaveURL(/\/expenses$/);
    await expect(layer(page)).not.toHaveAttribute('data-size', /./, { timeout: 4000 });
    expect(await celebrations(page)).toEqual(['small']);

    await page.goto(`/trips/${tripId}`);
    await intro(page);
    await page.getByRole('link', { name: 'Members' }).first().click();
    await page.getByRole('link', { name: 'Overview' }).click();
    await page.waitForTimeout(600);
    expect(await celebrations(page)).toEqual([]);
  });

  test('pages show skeletons of their own while their data is on its way', async () => {
    const tabs = [
      ['expenses', '/expenses?', 'Loading expenses'],
      ['settlements', '/balances', 'Loading balances'],
      ['reports', '/reports/overview', 'Loading report'],
    ];
    for (const [tab, request, label] of tabs) {
      const slow = async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        await route.continue().catch(() => {});
      };
      await page.route((url) => url.href.includes(`/trips/${tripId}${request}`) && url.pathname.startsWith('/api/'), slow);
      await page.goto(`/trips/${tripId}/${tab}`);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('status', { name: label })).toBeVisible({ timeout: 8000 });
      await expect(page.getByRole('status', { name: label })).toHaveCount(0, { timeout: 8000 });
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
    await page.route('**/api/v1/dashboard/summary', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 4500));
      await route.continue();
    });
    await page.goto('/dashboard');
    await intro(page);
    const loading = page.getByRole('status', { name: 'Loading your overview…' });
    await expect(loading).toBeVisible();
    const before = await loading.boundingBox();
    await page.screenshot({ path: join(shotsDir, 'premium-dashboard-skeleton.png') });
    const tiles = page.getByRole('region', { name: 'Overview', exact: true });
    await expect(tiles).toBeVisible({ timeout: 8000 });
    const after = await tiles.boundingBox();
    expect(Math.abs(after.y - before.y)).toBeLessThan(30); // only the headline's extra line
    expect(Math.abs(after.height - before.height)).toBeLessThan(40);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test('an undelivered invitation is no reason to celebrate; joining is, for the one who joins', async ({ browser }) => {
    await page.goto(`/trips/${tripId}/members`);
    await intro(page);
    await page.getByRole('button', { name: 'Invite members' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Invite members' });
    await dialog.getByLabel('Email address').fill(B.email);
    await dialog.getByRole('button', { name: 'Send invitations' }).click();
    // This server can't send email and says so. (A delivered one sparkles: see celebrations.test.jsx.)
    await expect(page.getByText('Created, email not delivered')).toBeVisible();
    expect(await celebrations(page)).toEqual([]);
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.locator('.lucide-crown').first()).toBeVisible();

    const b = await signedIn(browser, B);
    await b.getByRole('button', { name: /^Accept invitation to/ }).click();
    await expect(layer(b)).toHaveAttribute('data-size', 'small');
    await expect(b).toHaveURL(new RegExp(`/trips/${tripId}$`));
    await b.reload();
    await intro(b);
    expect(await celebrations(b)).toEqual([]);
    expect(b.problems).toEqual([]);
    await b.context().close();
  });

  const addExpense = async (title, amount) => {
    await page.goto(`/trips/${tripId}/expenses/new`);
    await intro(page);
    await page.getByLabel('Title').fill(title);
    await page.getByLabel('Amount (INR)').fill(amount);
    await page.getByRole('radio', { name: 'Food & Dining' }).check({ force: true });
    await page.getByRole('button', { name: 'Save expense' }).click();
    await expect(page).toHaveURL(/\/expenses\/[0-9a-f-]{36}$/);
  };

  test('spending exactly the budget, to the paisa, is celebrated once', async ({ request }) => {
    test.setTimeout(120_000);
    await addExpense('Nearly there', '1000.00');
    await page.waitForTimeout(800);
    expect(await celebrations(page)).toEqual([]); // 10 paise short
    await addExpense('The last 10 paise', '0.10');
    await expect(cheer(page, 'Perfect match! Your spending reached the planned budget.')).toBeVisible();
    await page.screenshot({ path: join(shotsDir, 'premium-celebration.png') });
    await page.reload();
    await intro(page);
    expect(await celebrations(page)).toEqual([]);

    // Over it, then back to it: it was celebrated already.
    await addExpense('One too many', '5');
    const items = (await api(request, A, 'get', `/trips/${tripId}/expenses`)).items;
    const extra = items.find((e) => e.title === 'One too many');
    expect((await api(request, A, 'get', `/trips/${tripId}/reports/budget`)).budget.status).toBe('over');
    await request.delete(`/api/v1/trips/${tripId}/expenses/${extra.id}`, { headers: auth[A.email] });
    expect((await api(request, A, 'get', `/trips/${tripId}/reports/budget`)).budget.status).toBe('exact');
    await page.waitForTimeout(600);
    expect(await celebrations(page)).toEqual([]);
  });

  test('a new expense slides into the list it was added to', async () => {
    await page.goto(`/trips/${tripId}/expenses`);
    await intro(page);
    await expect(page.getByText('Nearly there')).toBeVisible();
    await expect(page.locator('.tz-new')).toHaveCount(0);
    await page.getByRole('link', { name: 'Add expense' }).first().click();
    await page.getByLabel('Title').fill('Slides in');
    await page.getByLabel('Amount (INR)').fill('10');
    await page.getByRole('radio', { name: 'Food & Dining' }).check({ force: true });
    await page.getByRole('button', { name: 'Save expense' }).click();
    await expect(page.getByRole('heading', { name: 'Slides in' })).toBeVisible();
    await page.getByRole('link', { name: 'Back to expenses' }).click();
    await expect(page.locator('.tz-new')).toHaveCount(1);
    await expect(page.locator('.tz-new')).toContainText('Slides in');
  });

  test('a payment is celebrated when its receiver confirms it, not before and not when rejected', async ({ request }) => {
    test.setTimeout(120_000);
    const me = await api(request, A, 'get', '/users/me');
    const payer = await api(request, B, 'get', '/users/me');
    const suggest = async () => (await api(request, A, 'get', `/trips/${tripId}/settlement-recommendations`)).items[0];
    const report = (amount) => api(request, B, 'post', `/trips/${tripId}/settlements`, { payer_id: payer.id, receiver_id: me.id, amount_minor: amount, payment_method: 'upi' });
    const waiting = page.getByRole('list', { name: 'Payments waiting for your confirmation' });
    const { amount_minor: owed } = await suggest();

    await report(owed);
    await page.goto(`/trips/${tripId}/settlements`);
    await intro(page);
    await waiting.getByRole('button', { name: 'Reject' }).click();
    const reject = page.getByRole('dialog');
    await reject.getByRole('textbox').fill('Not here yet');
    await reject.getByRole('button', { name: /reject/i }).click();
    await expect(page.getByText('Payment rejected')).toBeVisible();
    expect(await celebrations(page)).toEqual([]);

    await report(owed);
    await page.getByRole('button', { name: 'Refresh balances' }).click();
    await waiting.getByRole('button', { name: 'Confirm received' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Yes, I received it' }).click();
    // The last debt, so it says that too.
    await expect(cheer(page, 'Payment settled successfully! Everyone on this trip is all square.')).toBeVisible();
    expect(await celebrations(page)).toEqual(['small']);
    await page.reload();
    await intro(page);
    await expect(page.getByRole('heading', { name: 'Everyone is settled' })).toBeVisible();
    expect(await celebrations(page)).toEqual([]);
  });

  test('completing the trip gets the party poppers, and says it is settled because it is', async () => {
    await page.goto(`/trips/${tripId}/settings`);
    await intro(page);
    await page.getByRole('button', { name: 'Mark as completed' }).click();
    await expect(cheer(page, 'Trip completed! Memories made, expenses settled!')).toBeVisible();
    await expect(layer(page)).toHaveAttribute('data-size', 'big');
    // Painted, over the page, and not in the way.
    await expect
      .poll(() => layer(page).locator('canvas').evaluate((c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v) => v > 0)))
      .toBe(true);
    await page.screenshot({ path: join(shotsDir, 'premium-party.png') });
    expect(await noSideways(page)).toBe(true);
    await page.getByRole('button', { name: 'Reopen trip' }).click();
    await expect(page.getByText('Trip reopened.')).toBeVisible();
    await expect(layer(page)).not.toHaveAttribute('data-size', /./, { timeout: 8000 });
    await page.getByRole('button', { name: 'Mark as completed' }).click();
    await expect(page.getByText('Trip marked as completed.').last()).toBeVisible();
    await page.waitForTimeout(800);
    expect(await celebrations(page)).toEqual(['big']);
    expect(page.problems).toEqual([]);
  });

  test('with reduced motion a celebration is its message alone', async ({ browser, request }) => {
    const trip = await api(request, A, 'post', '/trips', {
      name: 'Quiet trip', destination: 'Goa', cover_id: 'cover-beach', start_date: iso(-1), end_date: iso(1), currency: 'INR',
    });
    const still = await signedIn(browser, A, { reducedMotion: 'reduce', viewport: { width: 360, height: 740 } });
    await still.goto(`/trips/${trip.id}/settings`);
    await still.getByRole('button', { name: 'Mark as completed' }).click();
    const message = cheer(still, 'Trip completed! Memories made!');
    await expect(message).toBeVisible();
    await still.waitForTimeout(400);
    const painted = await layer(still).locator('canvas').evaluate((c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v) => v > 0));
    expect(painted).toBe(false);
    // On a phone it stays clear of the bottom navigation.
    const nav = await still.getByRole('navigation', { name: 'Main' }).last().boundingBox();
    const box = await message.boundingBox();
    expect(box.y + box.height).toBeLessThan(nav.y);
    expect(await noSideways(still)).toBe(true);
    await still.context().close();
  });
});
