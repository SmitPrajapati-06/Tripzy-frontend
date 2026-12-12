import { expect, test } from '@playwright/test';
import { waitForLink } from './mailbox.js';

// Every page at every supported size: can it be read, reached and pressed? And the essential
// tasks, done with a finger on a phone. Real backend, realistic (long, large) content.
const PASSWORD = 'Sup3r$ecret!';
const stamp = Date.now();
const A = { name: 'Aishwarya Kingsley-Montgomery', email: `mob.a.${stamp}@example.com` };
const B = { name: 'Balasubramaniam Venkataraghavan', email: `mob.b.${stamp}@example.com` };
const FAMILIES = [
  { name: 'phone', touch: true, sizes: [[320, 568], [360, 800], [375, 812], [390, 844], [430, 932], [844, 390]] },
  { name: 'tablet', touch: true, sizes: [[600, 960], [768, 1024], [1024, 768]] },
  // 640×360 is what a 1280×720 laptop shows at 200 % zoom.
  { name: 'computer', touch: false, sizes: [[640, 360], [1280, 720], [1440, 900], [1920, 1080]] },
];
const day = (offset) => {
  const d = new Date(Date.now() + offset * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const state = {};
test.describe.configure({ mode: 'default' });

/** Runs in the page: everything that is wrong with it right now. */
function inspect({ touch }) {
  const found = [];
  const name = (el) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.innerText || el.placeholder || el.name || '').trim().replace(/\s+/g, ' ').slice(0, 45)}"`;
  const w = document.documentElement.clientWidth;
  const h = window.innerHeight;
  if (document.documentElement.scrollWidth > w) found.push(`page scrolls sideways (${document.documentElement.scrollWidth} > ${w})`);
  for (const img of document.images) if (img.complete && !img.naturalWidth) found.push(`broken image ${img.src}`);
  const scope = document.querySelector('[role=dialog][aria-modal=true]') ?? document;
  const controls = [...scope.querySelectorAll('a[href], button, input, select, textarea, [role=button], [role=tab], [role=menuitem]')];
  for (const el of controls) {
    const style = getComputedStyle(el);
    let box = el.getBoundingClientRect();
    if (!box.width || style.visibility === 'hidden' || el.closest('.sr-only, [inert], [aria-hidden=true]') || box.width <= 1) continue;
    if (['radio', 'checkbox', 'file'].includes(el.type) && (style.opacity === '0' || style.position === 'absolute')) continue; // its label is what's pressed
    const scroller = (() => {
      for (let p = el.parentElement; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return p;
      return null;
    })();
    const clipped = !!el.parentElement.closest('.truncate'); // cut short with an ellipsis, on purpose
    if (!scroller && !clipped && (box.left < -1 || box.right > w + 1)) found.push(`outside the screen: ${name(el)} ${Math.round(box.left)}–${Math.round(box.right)}`);
    if (/^(BUTTON|A)$/.test(el.tagName) && style.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1 && style.textOverflow !== 'ellipsis') found.push(`text cut off: ${name(el)}`);
    if (touch && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && !['radio', 'checkbox', 'file', 'range'].includes(el.type) && parseFloat(style.fontSize) < 16) found.push(`iPhones zoom in on ${name(el)} (${style.fontSize})`);
    // A link inside a sentence may be as small as its text.
    const inText = el.tagName === 'A' && style.display === 'inline';
    const label = ['radio', 'checkbox'].includes(el.type) ? el.closest('label') ?? document.querySelector(`label[for="${el.id}"]`) : null;
    const target = label?.getBoundingClientRect() ?? box;
    if (touch && !inText && Math.min(target.width, target.height) < 32) found.push(`hard to press: ${name(el)} ${Math.round(target.width)}×${Math.round(target.height)}`);
    if (el.disabled || inText) continue;
    const menu = document.querySelector('[role=menu], header [role=dialog]');
    if (menu && !menu.contains(el)) continue; // under an open menu, on purpose
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    box = el.getBoundingClientRect();
    const x = Math.min(Math.max(box.left + box.width / 2, 0), w - 1);
    const y = Math.min(Math.max(box.top + box.height / 2, 0), h - 1);
    const hit = document.elementFromPoint(x, y);
    if (hit && !el.contains(hit) && !hit.contains(el) && !(el.labels && [...el.labels].some((l) => l.contains(hit))) && !hit.closest('[data-testid=celebrations], [role=menu], [data-popover]')) {
      found.push(`covered: ${name(el)} by ${name(hit)} .${String(hit.className?.baseVal ?? hit.className).slice(0, 40)}`);
    }
  }
  // Words wider than the box that clips them, without an ellipsis to say so.
  for (const el of scope.querySelectorAll('h1, h2, h3, p, span, td, th, dt, dd, label')) {
    const style = getComputedStyle(el);
    if (style.overflowX === 'hidden' && style.textOverflow !== 'ellipsis' && style.webkitLineClamp === 'none' && el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 2) found.push(`text cut off: ${name(el)}`);
  }
  window.scrollTo(0, 0);
  return [...new Set(found)];
}

const problems = new Map(); // what -> where
async function check(page, where, touch, sizes) {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(120);
    for (const what of await page.evaluate(inspect, { touch })) {
      const key = `${where.replace(/[0-9a-f-]{36}/g, ':id')} — ${what}`;
      problems.set(key, [...(problems.get(key) ?? []), width]);
    }
  }
}

async function register(request, u) {
  expect((await request.post('/api/v1/auth/register', { data: { full_name: u.name, email: u.email, password: PASSWORD, confirm_password: PASSWORD } })).status()).toBe(201);
  const token = new URL(await waitForLink({ to: u.email, subject: 'verify', path: '/verify-email' })).searchParams.get('token');
  expect((await request.post('/api/v1/auth/verify-email', { data: { token } })).status()).toBe(200);
  const login = await (await request.post('/api/v1/auth/login', { data: { email: u.email, password: PASSWORD, remember_me: false } })).json();
  u.headers = { Authorization: `Bearer ${login.access_token}` };
  u.id = login.user.id;
}
async function api(request, u, method, path, data) {
  const res = await request[method](`/api/v1${path}`, { headers: u.headers, data });
  expect(res.ok(), `${method} ${path} ${res.status()} ${await res.text()}`).toBe(true);
  return res.json();
}
async function signIn(browser, u, { touch, size }) {
  const context = await browser.newContext({
    viewport: { width: size[0], height: size[1] }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1, reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/Failed to load resource|WebSocket|ERR_/.test(m.text()) && page.errors.push(m.text()));
  await page.goto('/login');
  await page.getByLabel('Email address').fill(u.email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  return page;
}

test.beforeAll(async ({ request }) => {
  await register(request, A);
  await register(request, B);
  const trip = await api(request, A, 'post', '/trips', {
    name: 'Monsoon Backpacking Expedition Across the Western Ghats 2031', destination: 'Thiruvananthapuram, Munnar and Kodaikanal, South India',
    description: 'Waterfalls, tea estates and a lot of rain. '.repeat(4), cover_id: 'cover-mountains', start_date: day(-2), end_date: day(9), estimated_budget: '9876543.21',
  });
  state.trip = trip.id;
  await api(request, A, 'post', `/trips/${trip.id}/invitations`, { emails: [B.email, `pending.person.with.a.long.address.${stamp}@subdomain.example.com`], role: 'member' });
  await request.post(`/api/v1/trips/${trip.id}/invitation-links`, { headers: A.headers, data: { role: 'viewer' } });
  const token = new URL(await waitForLink({ to: B.email, subject: 'invited you', path: '/invite' })).searchParams.get('token');
  await api(request, B, 'post', '/invitations/accept', { token });
  const titles = ['Seven-course seafood dinner at Fisherman’s Wharf with everybody', 'Taxi', 'Hotel: three rooms, four nights, sea view and breakfast included', 'Antidisestablishmentarianism', 'Chai', 'Museum'];
  for (const [i, title] of titles.entries()) {
    const payer = i % 2 ? B : A;
    const amount = [123_456_789, 45_050, 98_765_432, 1, 2_000, 350_000][i];
    const expense = await api(request, payer, 'post', `/trips/${trip.id}/expenses`, {
      title, amount_minor: amount, category_id: ['food_dining', 'transportation', 'accommodation', 'shopping', 'food_dining', 'other'][i], expense_date: day(-i % 3),
      payers: [{ user_id: payer.id, amount_minor: amount }], participants: [{ user_id: A.id }, { user_id: B.id }],
    });
    state.expense ??= expense.id;
  }
  const { items } = await api(request, A, 'get', `/trips/${trip.id}/settlement-recommendations`);
  const payer = items[0].payer.id === A.id ? A : B;
  state.payer = payer;
  state.receiver = payer === A ? B : A;
  await api(request, payer, 'post', `/trips/${trip.id}/settlements`, { payer_id: payer.id, receiver_id: state.receiver.id, amount_minor: 12_345, payment_method: 'upi', reference: 'UTR1234567890123456', note: 'First part' });
});

for (const { name, touch, sizes } of FAMILIES) {
  test(`every page on a ${name}: nothing cut off, covered, off screen or too small to press`, async ({ browser }) => {
    test.setTimeout(600_000);
    problems.clear();
    const page = await signIn(browser, A, { touch, size: sizes[0] });
    const t = `/trips/${state.trip}`;
    const pages = [
      '/dashboard', '/trips', '/trips/new', '/trips/archived', t, `${t}/edit`, `${t}/members`, `${t}/expenses`, `${t}/expenses/new`, `${t}/expenses/${state.expense}`,
      `${t}/expenses/${state.expense}/edit`, `${t}/settlements`, `${t}/activity`, `${t}/reports`, `${t}/settings`, '/notifications', '/profile', '/profile/edit', '/profile/avatar',
      '/profile/password', '/profile/notifications', '/profile/activity', '/no-such-page', '/trips/00000000-0000-4000-8000-000000000000', '/invite?token=nonsense', '/verify-email?token=nonsense', '/reset-password?token=nonsense',
    ];
    for (const path of pages) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await expect(page.locator('h1').first(), path).toBeVisible();
      await check(page, path, touch, sizes);
    }

    // Things that open.
    const opened = async (path, label, open) => {
      await page.setViewportSize({ width: sizes[0][0], height: sizes[0][1] });
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await open();
      await page.waitForTimeout(250);
      await check(page, `${path} [${label}]`, touch, sizes);
      await page.keyboard.press('Escape');
    };
    await opened(`${t}/expenses`, 'filters', () => page.getByRole('button', { name: 'Filters' }).click());
    for (const split of ['Custom amounts', 'Percentages', 'Shares']) {
      await opened(`${t}/expenses/new`, split, async () => {
        await page.getByLabel('Amount (INR)').fill('123456.78');
        await page.getByText(split, { exact: true }).first().click();
      });
    }
    await opened(`${t}/members`, 'invite', () => page.getByRole('button', { name: 'Invite members' }).first().click());
    await opened(`${t}/members`, 'link', () => page.getByRole('button', { name: 'Create invitation link' }).first().click());
    await opened(`${t}/members`, 'member actions', () => page.getByRole('button', { name: `Actions for ${B.name}` }).first().click());
    await opened(`${t}/expenses/${state.expense}`, 'delete', () => page.getByRole('button', { name: /Delete/ }).first().click());
    await opened(`${t}/settlements`, 'record payment', () => page.getByRole('button', { name: 'Record payment' }).first().click());
    await opened('/profile', 'log out', () => page.getByRole('button', { name: 'Log out' }).first().click());
    await opened('/dashboard', 'user menu', () => page.locator('header button[aria-haspopup]').last().click());
    await opened('/dashboard', 'notifications', () => page.getByRole('button', { name: /notifications/i }).first().click());

    const errors = page.errors;
    await page.context().close();

    const guest = await browser.newContext({ viewport: { width: sizes[0][0], height: sizes[0][1] }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
    const visitor = await guest.newPage();
    for (const path of ['/login', '/register', '/forgot-password', '/check-email', '/invite?token=nonsense']) {
      await visitor.goto(path);
      await visitor.waitForLoadState('networkidle');
      await check(visitor, `${path} (signed out)`, touch, sizes);
    }
    await visitor.goto('/register');
    await visitor.getByRole('button', { name: /create account/i }).click();
    await check(visitor, '/register [errors]', touch, sizes);
    await guest.close();

    expect.soft(errors).toEqual([]);
    expect.soft([...problems].map(([what, where]) => `${what} @ ${where.join(', ')}`)).toEqual([]);
  });
}

test('the essential tasks, with a finger on a 360-pixel phone', async ({ browser }) => {
  test.setTimeout(180_000);
  const page = await signIn(browser, A, { touch: true, size: [360, 800] });
  const nav = page.getByRole('navigation', { name: 'Main' }).last();

  await nav.getByRole('link', { name: 'Trips' }).tap();
  await expect(page).toHaveURL(/\/trips$/);
  await page.getByRole('link', { name: /New trip|Create trip/ }).first().tap();
  await page.locator('label', { has: page.getByRole('radio', { name: 'Sunny Beach' }) }).tap();
  await page.getByLabel('Trip name').fill('Thumb trip');
  await page.getByLabel('Destination').fill('Goa');
  await page.getByLabel('Start date').fill(day(0));
  await page.getByLabel('End date').fill(day(3));
  await page.getByRole('button', { name: 'Create trip' }).tap();
  await expect(page).toHaveURL(/\/trips\/[0-9a-f-]{36}$/);

  await page.goto(`/trips/${state.trip}/expenses`);
  await page.getByRole('link', { name: 'Add expense' }).first().tap();
  await page.getByLabel('Title').fill('Ice cream');
  const amount = page.getByLabel('Amount (INR)');
  await expect(amount).toHaveAttribute('inputmode', 'decimal'); // a number keyboard
  await amount.fill('90.50');
  await page.locator('label', { has: page.getByRole('radio', { name: 'Food & Dining' }) }).tap();
  await page.getByRole('button', { name: 'Save expense' }).tap();
  await expect(page).toHaveURL(/\/expenses\/[0-9a-f-]{36}$/);
  await expect(page.getByText('₹90.50').first()).toBeVisible();

  await page.getByRole('link', { name: 'Settlements' }).tap();
  await expect(page).toHaveURL(/\/settlements$/);
  await expect(page.getByRole('region', { name: 'Balance summary' })).toBeVisible();
  await page.context().close();

  const receiver = await signIn(browser, state.receiver, { touch: true, size: [360, 800] });
  await receiver.goto(`/trips/${state.trip}/settlements`);
  await receiver.getByRole('button', { name: 'Confirm received' }).first().tap();
  await receiver.getByRole('button', { name: 'Yes, I received it' }).tap();
  await expect(receiver.getByText('Payment settled successfully!')).toBeVisible();
  await receiver.context().close();
});

test('a change by one person reaches another without a live connection', async ({ browser, request }) => {
  test.setTimeout(120_000);
  const page = await signIn(browser, B, { touch: true, size: [390, 844] });
  await page.routeWebSocket('**/api/v1/ws', (ws) => ws.close());
  await page.goto(`/trips/${state.trip}/expenses`);
  await expect(page.getByText('Chai').first()).toBeVisible();
  await page.waitForTimeout(2500);
  const began = Date.now();
  await api(request, A, 'post', `/trips/${state.trip}/expenses`, {
    title: 'Seen without a refresh', amount_minor: 500, category_id: 'food_dining', expense_date: day(0),
    payers: [{ user_id: A.id, amount_minor: 500 }], participants: [{ user_id: A.id }, { user_id: B.id }],
  });
  await expect(page.getByRole('link', { name: /Seen without a refresh/ }).first()).toBeVisible({ timeout: 14_000 });
  console.log(`[audit] reached the other person after ${((Date.now() - began) / 1000).toFixed(1)} s`);
  // Removed while looking at it: the trip goes away.
  const { items } = await api(request, A, 'get', `/trips/${state.trip}/members`);
  const me = items.find((m) => m.user.id === B.id);
  await request.delete(`/api/v1/trips/${state.trip}/members/${me.id}`, { headers: A.headers });
  await expect(page.getByText('Seen without a refresh')).toHaveCount(0, { timeout: 14_000 });
  await page.context().close();
});
