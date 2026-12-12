import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { dbQuery, e2eDatabase } from './db.mjs';
import { waitForLink } from './mailbox.js';

// Phase 7: dashboard, notifications and live updates with five real users in
// separate browser sessions, on the isolated E2E database. Numbers on screen
// are compared with the rows in the database.
const PASSWORD = 'Sup3r$ecret!';
const stamp = Date.now();
const user = (key, name) => ({ name, email: `${key}.p7.${stamp}@example.com` });
const A = user('anil', 'Anil Admin');
const B = user('bela', 'Bela Member');
const C = user('chet', 'Chet Member');
const D = user('disha', 'Disha Invited');
const X = user('xena', 'Xena Outsider');
const PEOPLE = [A, B, C, D, X];
const TRIP = 'Phase Seven Trip';
const shotsDir = join(dirname(fileURLToPath(import.meta.url)), '.tmp', 'screens');
mkdirSync(shotsDir, { recursive: true });
const sqlite = e2eDatabase().kind === 'sqlite';

const iso = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const sqlId = (id) => {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('bad id');
  return sqlite ? id.replaceAll('-', '') : id;
};
const rupees = (minor) => `₹${Math.floor(minor / 100).toLocaleString('en-IN')}.${String(minor % 100).padStart(2, '0')}`;

const headers = {};
const ids = {};
let tripId;

async function login(page, { email }) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}
/** A separate signed-in browser session. Resolves once its live connection is accepted. */
async function session(browser, who) {
  const context = await browser.newContext();
  const page = await context.newPage();
  let live = false;
  page.on('websocket', (ws) => {
    if (ws.url().includes('/api/v1/ws')) ws.on('framereceived', ({ payload }) => String(payload).includes('"ready"') && (live = true));
  });
  await login(page, who);
  await expect.poll(() => live, { message: 'live connection' }).toBe(true);
  return { page, context };
}
const stat = (page, label) => page.getByRole('region', { name: 'Overview' }).getByRole('link', { name: new RegExp(label) });
const bell = (page, n) => page.getByRole('button', { name: n ? `Notifications, ${n} unread` : 'Notifications', exact: true });
const get = async (request, who, path) => {
  const res = await request.get(`/api/v1${path}`, { headers: headers[who.email] });
  expect(res.status(), path).toBe(200);
  return res.json();
};
const addExpense = async (request, payer, people, amount, title) => {
  const res = await request.post(`/api/v1/trips/${tripId}/expenses`, {
    headers: headers[payer.email],
    data: {
      title, amount_minor: amount, category_id: 'food_dining', expense_date: iso(0),
      payers: [{ user_id: ids[payer.email], amount_minor: amount }],
      participants: people.map((p) => ({ user_id: ids[p.email] })),
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  return res.json();
};

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request }) => {
  test.setTimeout(120_000);
  for (const u of PEOPLE) {
    const res = await request.post('/api/v1/auth/register', { data: { full_name: u.name, email: u.email, password: PASSWORD, confirm_password: PASSWORD } });
    expect(res.status()).toBe(201);
    const token = new URL(await waitForLink({ to: u.email, subject: 'verify', path: '/verify-email' })).searchParams.get('token');
    expect((await request.post('/api/v1/auth/verify-email', { data: { token } })).status()).toBe(200);
    const signIn = await request.post('/api/v1/auth/login', { data: { email: u.email, password: PASSWORD, remember_me: false } });
    headers[u.email] = { Authorization: `Bearer ${(await signIn.json()).access_token}` };
    ids[u.email] = (await get(request, u, '/users/me')).id;
  }
  const trip = await request.post('/api/v1/trips', {
    headers: headers[A.email],
    data: { name: TRIP, destination: 'Hampi, India', cover_id: 'cover-mountains', start_date: iso(-1), end_date: iso(3) },
  });
  tripId = (await trip.json()).id;
  for (const u of [B, C]) {
    expect((await request.post(`/api/v1/trips/${tripId}/invitations`, { headers: headers[A.email], data: { emails: [u.email], role: 'member' } })).status()).toBe(200);
    const token = new URL(await waitForLink({ to: u.email, subject: 'invited you', path: '/invite' })).searchParams.get('token');
    expect((await request.post('/api/v1/invitations/accept', { headers: headers[u.email], data: { token } })).status()).toBe(200);
  }
  await addExpense(request, A, [A, B, C], 300_000, 'Hotel');
});

test('each user sees only their own dashboard, with the database numbers', async ({ browser, request }) => {
  const total = Number(dbQuery(`SELECT SUM(amount_minor) AS n FROM expenses WHERE trip_id = '${sqlId(tripId)}' AND status = 'active'`)[0].n);
  const nets = Object.fromEntries(
    dbQuery(`SELECT s.user_id AS uid, SUM(s.net_amount_minor) AS n FROM expense_splits s JOIN expenses e ON e.id = s.expense_id WHERE e.trip_id = '${sqlId(tripId)}' AND e.status = 'active' GROUP BY s.user_id`)
      .map((r) => [String(r.uid).replaceAll('-', ''), Number(r.n)]),
  );
  for (const u of [A, B]) {
    const { page, context } = await session(browser, u);
    const net = nets[ids[u.email].replaceAll('-', '')];
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Welcome back, ${u.name.split(' ')[0]}!`);
    await expect(stat(page, 'Total expenses')).toContainText(rupees(total));
    await expect(stat(page, 'You owe')).toContainText(rupees(Math.max(0, -net)));
    await expect(stat(page, 'You’re owed')).toContainText(rupees(Math.max(0, net)));
    const article = page.getByRole('article').filter({ hasText: TRIP });
    await expect(article).toContainText(u === A ? 'Admin' : 'Member');
    await expect(article).toContainText(rupees(Math.abs(net)));
    // The same as Phase 6's balances.
    const balances = await get(request, u, `/trips/${tripId}/balances`);
    expect(balances.my_balance.adjusted_minor).toBe(net);
    await context.close();
  }
  const { page, context } = await session(browser, X);
  await expect(page.getByText('No trips yet')).toBeVisible();
  await expect(page.getByText(TRIP)).toHaveCount(0);
  await expect(bell(page, 0)).toBeVisible();
  await context.close();
});

test('live: an expense reaches the other members, not the actor or an outsider', async ({ browser, request }) => {
  test.setTimeout(90_000);
  const [a, b, c, x] = [await session(browser, A), await session(browser, B), await session(browser, C), await session(browser, X)];
  const before = (await get(request, B, '/notifications/unread-count')).unread_count;
  const actorBefore = (await get(request, A, '/notifications/unread-count')).unread_count;
  await expect(bell(b.page, before)).toBeVisible();

  // A adds it through the real UI.
  await a.page.goto(`/trips/${tripId}/expenses/new`);
  await a.page.getByLabel('Title').fill('Boat ride');
  await a.page.getByLabel('Amount (INR)').fill('600');
  await a.page.getByRole('radio', { name: 'Food & Dining' }).check({ force: true });
  await a.page.getByRole('button', { name: 'Save expense' }).click();
  await expect(a.page).toHaveURL(new RegExp(`/trips/${tripId}/expenses`));
  await expect.poll(async () => (await get(request, A, '/dashboard/summary')).finances[0].total_expenses_minor).toBe(360_000);

  // Well under the 30 s polling interval: this came over the live connection.
  await expect(bell(b.page, before + 1)).toBeVisible({ timeout: 6000 });
  await expect(stat(b.page, 'You owe')).toContainText(rupees(120_000), { timeout: 6000 });
  await expect(stat(c.page, 'Total expenses')).toContainText(rupees(360_000), { timeout: 6000 });
  expect((await get(request, A, '/notifications/unread-count')).unread_count).toBe(actorBefore);
  expect((await get(request, X, '/notifications')).total).toBe(0);
  await expect(bell(x.page, 0)).toBeVisible();

  // B opens it: marked read and taken to the expense.
  await bell(b.page, before + 1).click();
  const panel = b.page.getByRole('dialog', { name: 'Notifications' });
  await panel.getByRole('listitem').filter({ hasText: 'Boat ride' }).getByRole('button').first().click();
  await expect(b.page).toHaveURL(new RegExp(`/trips/${tripId}/expenses/`));
  await expect(b.page.getByRole('heading', { name: 'Boat ride' })).toBeVisible();
  await expect(bell(b.page, before)).toBeVisible();
  for (const s of [a, b, c, x]) await s.context.close();
});

test('read state survives refresh and a new login, and syncs between two sessions of one user', async ({ browser, request }) => {
  const one = await session(browser, B);
  const two = await session(browser, B);
  const count = (await get(request, B, '/notifications/unread-count')).unread_count;
  expect(count).toBeGreaterThan(0);
  await expect(bell(one.page, count)).toBeVisible();
  await expect(bell(two.page, count)).toBeVisible();
  await one.page.goto('/notifications');
  await one.page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(bell(one.page, 0)).toBeVisible();
  await expect(bell(two.page, 0)).toBeVisible({ timeout: 6000 });
  await one.page.reload();
  await expect(bell(one.page, 0)).toBeVisible();
  await one.page.getByRole('button', { name: 'Unread' }).click();
  await expect(one.page.getByText('Nothing unread')).toBeVisible();
  await one.context.close();
  await two.context.close();
  const again = await session(browser, B);
  await expect(bell(again.page, 0)).toBeVisible();
  await again.context.close();
});

test('invitation: arrives live and is accepted from the dashboard', async ({ browser, request }) => {
  const d = await session(browser, D);
  await expect(d.page.getByText('Nothing is waiting for you.')).toBeVisible();
  expect((await request.post(`/api/v1/trips/${tripId}/invitations`, { headers: headers[A.email], data: { emails: [D.email], role: 'member' } })).status()).toBe(200);
  await expect(d.page.getByRole('heading', { name: 'Trip invitations' })).toBeVisible({ timeout: 6000 });
  await expect(bell(d.page, 1)).toBeVisible({ timeout: 6000 });
  await d.page.getByRole('button', { name: `Accept invitation to ${TRIP}` }).click();
  await expect(d.page).toHaveURL(new RegExp(`/trips/${tripId}$`));
  await d.page.goto('/dashboard');
  await expect(d.page.getByRole('article').filter({ hasText: TRIP })).toContainText('4 members');
  await d.context.close();
});

test('payment: reported by one, confirmed on the other dashboard, both balances follow live', async ({ browser, request }) => {
  const a = await session(browser, A);
  const b = await session(browser, B);
  await expect(stat(b.page, 'You owe')).toContainText(rupees(120_000));
  const res = await request.post(`/api/v1/trips/${tripId}/settlements`, {
    headers: headers[B.email],
    data: { payer_id: ids[B.email], receiver_id: ids[A.email], amount_minor: 20_000, payment_method: 'cash' },
  });
  expect(res.status(), await res.text()).toBe(201);
  const confirm = a.page.getByRole('button', { name: `Confirm payment of ${rupees(20_000)} from ${B.name}` });
  await expect(confirm).toBeVisible({ timeout: 6000 });
  await expect(stat(b.page, 'You owe')).toContainText(rupees(120_000)); // pending doesn't count
  await confirm.click();
  await a.page.screenshot({ path: join(shotsDir, 'p7-confirm.png') });
  await a.page.getByRole('dialog').getByRole('button', { name: 'Yes, I received it' }).click();
  await expect(confirm).toHaveCount(0);
  await expect(stat(b.page, 'You owe')).toContainText(rupees(100_000), { timeout: 6000 });
  await expect(stat(a.page, 'You’re owed')).toContainText(rupees(220_000));
  const rows = dbQuery(`SELECT status FROM settlements WHERE trip_id = '${sqlId(tripId)}'`);
  expect(rows.map((r) => r.status)).toEqual(['confirmed']);
  await a.context.close();
  await b.context.close();
});

test("nobody can touch another user's notifications", async ({ request }) => {
  const [mine] = (await get(request, B, '/notifications')).items;
  for (const who of [A, X]) {
    expect((await request.patch(`/api/v1/notifications/${mine.id}/read`, { headers: headers[who.email] })).status()).toBe(404);
    expect((await request.delete(`/api/v1/notifications/${mine.id}`, { headers: headers[who.email] })).status()).toBe(404);
  }
  expect((await request.get('/api/v1/notifications')).status()).toBe(401);
  expect((await get(request, B, '/notifications')).items.some((n) => n.id === mine.id)).toBe(true);
  expect((await request.get(`/api/v1/trips/${tripId}`, { headers: headers[X.email] })).status()).toBe(404);
});

test('a dropped connection catches up on reconnection', async ({ browser, request }) => {
  test.setTimeout(90_000);
  const b = await session(browser, B);
  const total = (await get(request, B, '/dashboard/summary')).finances[0].total_expenses_minor;
  await expect(stat(b.page, 'Total expenses')).toContainText(rupees(total));
  const dropped = [];
  // Route the next connections through a proxy we control, then cut the first one.
  await b.page.routeWebSocket(/\/api\/v1\/ws/, (ws) => {
    const server = ws.connectToServer();
    dropped.push({ ws, server });
  });
  await b.page.reload();
  await expect.poll(() => dropped.length).toBeGreaterThan(0);
  await expect(stat(b.page, 'Total expenses')).toContainText(rupees(total));
  await b.page.waitForTimeout(1500);
  const connections = dropped.length;
  await dropped.at(-1).ws.close({ code: 1012 });
  await addExpense(request, A, [A, B], 10_000, 'While offline');
  await expect.poll(() => dropped.length, { timeout: 10_000 }).toBeGreaterThan(connections);
  await expect(stat(b.page, 'Total expenses')).toContainText(rupees(total + 10_000), { timeout: 10_000 });
  await b.context.close();
});

test('polling alone keeps the dashboard up to date', async ({ browser, request }) => {
  test.setTimeout(120_000);
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.routeWebSocket(/\/api\/v1\/ws/, (ws) => ws.close({ code: 1011 })); // no live connection at all
  await login(page, C);
  const total = (await get(request, C, '/dashboard/summary')).finances[0].total_expenses_minor;
  await expect(stat(page, 'Total expenses')).toContainText(rupees(total));
  await addExpense(request, A, [A, C], 5_000, 'Polled');
  await expect(stat(page, 'Total expenses')).toContainText(rupees(total + 5_000), { timeout: 40_000 });
  await context.close();
});

test('removal and archiving', async ({ browser, request }) => {
  const c = await session(browser, C);
  await c.page.goto(`/trips/${tripId}`);
  await expect(c.page.getByRole('heading', { level: 1, name: TRIP })).toBeVisible();
  const members = await get(request, A, `/trips/${tripId}/members`);
  const row = members.items.find((m) => m.user.id === ids[C.email]);
  const removed = await request.delete(`/api/v1/trips/${tripId}/members/${row.id}`, { headers: headers[A.email] });
  expect([200, 204]).toContain(removed.status());
  await expect(c.page.getByRole('heading', { level: 1, name: TRIP })).toHaveCount(0, { timeout: 6000 });
  await c.page.goto('/dashboard');
  await expect(c.page.getByRole('article').filter({ hasText: TRIP })).toHaveCount(0);
  await c.context.close();

  const archived = await request.post(`/api/v1/trips/${tripId}/archive`, { headers: headers[A.email] });
  expect(archived.status(), await archived.text()).toBe(200);
  const b = await session(browser, B);
  await expect(b.page.getByText('No open trips')).toBeVisible();
  await expect(stat(b.page, 'Total trips')).toContainText('plus 1 archived');
  await b.context.close();
});

test('settings persist, and screens fit every size with the panel open', async ({ browser, request }) => {
  test.setTimeout(180_000);
  expect((await request.post(`/api/v1/trips/${tripId}/restore`, { headers: headers[A.email] })).status()).toBe(200);
  const { page, context } = await session(browser, B);
  await page.goto('/profile/notifications');
  const box = page.getByRole('checkbox', { name: 'Trips: email' });
  const was = await box.isChecked();
  const saved = page.waitForResponse((r) => r.url().endsWith('/notification-preferences') && r.request().method() === 'PATCH');
  await box.click();
  expect((await saved).status()).toBe(200);
  await page.reload();
  await expect(box).toBeChecked({ checked: !was });

  for (const [width, height] of [[320, 568], [375, 667], [430, 932], [768, 1024], [1024, 768], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    for (const path of ['/dashboard', '/notifications', '/profile/notifications']) {
      await page.goto(path);
      await expect(page.locator('main h1').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${path} @ ${width}`).toBeLessThanOrEqual(0);
      await page.screenshot({ path: join(shotsDir, `p7-${width}${path.replaceAll('/', '_')}.png`), fullPage: true });
    }
    await page.getByRole('button', { name: /^Notifications/ }).click();
    const panel = page.getByRole('dialog', { name: 'Notifications' });
    await expect(panel.getByRole('listitem').first()).toBeVisible();
    await expect(panel).toHaveCSS('opacity', '1'); // the opening animation has finished
    const b = await panel.boundingBox();
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(width);
    expect(b.y + b.height).toBeLessThanOrEqual(height);
    await page.screenshot({ path: join(shotsDir, `p7-${width}-panel.png`) });
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
  }
  await context.close();
});
