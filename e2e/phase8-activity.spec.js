import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { dbQuery, e2eDatabase } from './db.mjs';
import { waitForLink } from './mailbox.js';

// Phase 8: the activity history with real users in separate browser sessions, on
// the isolated E2E database. What's on screen is compared with the rows in it.
const PASSWORD = 'Sup3r$ecret!';
const stamp = Date.now();
const user = (key, name) => ({ name, email: `${key}.p8.${stamp}@example.com` });
const A = user('asha', 'Asha Admin');
const B = user('bina', 'Bina Member');
const C = user('chirag', 'Chirag Viewer');
const X = user('xavi', 'Xavi Outsider');
const PEOPLE = [A, B, C, X];
const TRIP = 'Phase Eight Trip';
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
/** A separate signed-in browser session, watching everything its live connection receives. */
async function session(browser, who) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const received = [];
  page.on('websocket', (ws) => {
    if (ws.url().includes('/api/v1/ws')) ws.on('framereceived', ({ payload }) => received.push(String(payload)));
  });
  await login(page, who);
  await expect.poll(() => received.some((m) => m.includes('"ready"')), { message: 'live connection' }).toBe(true);
  return { page, context, received };
}
const openActivity = async (page, search = '') => {
  await page.goto(`/trips/${tripId}/activity${search}`);
  await expect(page.getByRole('heading', { level: 2, name: 'Activity' })).toBeVisible();
};
const feed = (page) => page.getByRole('region', { name: 'Activity', exact: true });
const entry = (page, text) => feed(page).getByRole('listitem').filter({ has: page.getByRole('button', { name: text }) });
const get = async (request, who, path) => {
  const res = await request.get(`/api/v1${path}`, { headers: headers[who.email] });
  expect(res.status(), path).toBe(200);
  return res.json();
};
const post = async (request, who, path, data, status = [200, 201]) => {
  const res = await request.post(`/api/v1${path}`, { headers: headers[who.email], data });
  expect(status, await res.text()).toContain(res.status());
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
});

test('the whole story, done by two people in the real app, read by a third', async ({ browser, request }) => {
  test.setTimeout(240_000);
  const a = await session(browser, A);
  const b = await session(browser, B);

  await test.step('1-2. create a trip and invite', async () => {
    await a.page.goto('/trips/new');
    await a.page.getByLabel('Trip name').fill(TRIP);
    await a.page.getByLabel('Destination').fill('Hampi, India');
    await a.page.getByLabel('Start date').fill(iso(-1));
    await a.page.getByLabel('End date').fill(iso(4));
    await a.page.locator('label', { has: a.page.getByRole('radio', { name: 'Sunny Beach' }) }).click();
    await a.page.getByRole('button', { name: /^Create trip/ }).click();
    await expect(a.page).toHaveURL(/\/trips\/[0-9a-f-]{36}$/);
    tripId = a.page.url().split('/').pop();
    for (const [u, role] of [[B, 'member'], [C, 'viewer']]) {
      await post(request, A, `/trips/${tripId}/invitations`, { emails: [u.email], role });
    }
  });
  await test.step('3. accept', async () => {
    for (const u of [B, C]) {
      const token = new URL(await waitForLink({ to: u.email, subject: 'invited you', path: '/invite' })).searchParams.get('token');
      await post(request, u, '/invitations/accept', { token });
    }
  });
  await test.step('4. change a role', async () => {
    const members = await get(request, A, `/trips/${tripId}/members`);
    const row = members.items.find((m) => m.user.id === ids[B.email]);
    for (const role of ['viewer', 'member']) {
      const res = await request.patch(`/api/v1/trips/${tripId}/members/${row.id}/role`, { headers: headers[A.email], data: { role } });
      expect(res.status()).toBe(200);
    }
  });
  let expenseUrl;
  await test.step('5. add an expense in the app', async () => {
    await a.page.goto(`/trips/${tripId}/expenses/new`);
    await a.page.getByLabel('Title').fill('Boat ride');
    await a.page.getByLabel('Amount (INR)').fill('600');
    await a.page.getByRole('radio', { name: 'Food & Dining' }).check({ force: true });
    await a.page.getByRole('button', { name: 'Save expense' }).click();
    await expect(a.page).not.toHaveURL(/\/new$/);
    const [expense] = (await get(request, A, `/trips/${tripId}/expenses`)).items;
    expenseUrl = `/trips/${tripId}/expenses/${expense.id}`;
  });
  await test.step('6. edit it in the app', async () => {
    await a.page.goto(`${expenseUrl}/edit`);
    await expect(a.page.getByLabel('Title')).toHaveValue('Boat ride');
    await a.page.getByLabel('Title').fill('Sunset boat ride');
    await a.page.getByRole('button', { name: /^Save/ }).click();
    await expect(a.page).not.toHaveURL(/\/edit$/);
  });
  await test.step('7. change the split', async () => {
    const { version } = await get(request, A, expenseUrl);
    const res = await request.patch(`/api/v1${expenseUrl}`, {
      headers: headers[A.email],
      data: {
        version, split_type: 'percentage',
        participants: [{ user_id: ids[A.email], split_value: 2500 }, { user_id: ids[B.email], split_value: 7500 }],
      },
    });
    expect(res.status(), await res.text()).toBe(200);
  });
  await test.step('8-9. report a payment, and confirm it', async () => {
    const s = await post(request, B, `/trips/${tripId}/settlements`, { payer_id: ids[B.email], receiver_id: ids[A.email], amount_minor: 20_000, payment_method: 'cash' });
    await post(request, A, `/trips/${tripId}/settlements/${s.id}/confirm`);
  });

  await test.step('10-13. read it as the viewer: every entry, in order, with who, when and what changed', async () => {
    const c = await session(browser, C);
    await c.page.goto(`/trips/${tripId}`);
    await c.page.getByRole('link', { name: 'Activity', exact: true }).click();
    const rows = dbQuery(`SELECT action, description, actor_name FROM trip_activities WHERE trip_id = '${sqlId(tripId)}' ORDER BY created_at DESC`);
    expect(rows.map((r) => r.action)).toEqual([
      'settlement_confirmed', 'settlement_reported', 'expense_updated', 'expense_updated', 'expense_created',
      'member_role_changed', 'member_role_changed', 'invitation_accepted', 'invitation_accepted', 'member_invited', 'member_invited', 'trip_created',
    ]);
    const buttons = feed(c.page).getByRole('button', { name: /Show details/ });
    await expect(buttons).toHaveCount(rows.length);
    const shown = await buttons.allTextContents();
    rows.forEach((r, i) => expect(shown[i]).toContain(`${r.actor_name === C.name ? 'You' : r.actor_name} ${r.description}`));
    await expect(feed(c.page).getByRole('heading', { name: 'Today' })).toBeVisible();

    await expect(entry(c.page, /changed the title of “Sunset boat ride”/)).toContainText('Title: was Boat ride now Sunset boat ride');
    await expect(entry(c.page, /role from Member to Viewer/)).toContainText('Role: was Member now Viewer');
    const split = entry(c.page, /changed the participants and split/);
    await expect(split).toContainText('was Equal split now Percentages');
    await split.getByRole('button').click();
    const dialog = c.page.getByRole('dialog', { name: 'Activity details' });
    await expect(dialog).toContainText('Asha Admin (25%), Bina Member (75%)');
    await expect(dialog).toContainText('Asha Admin ₹150.00, Bina Member ₹450.00');
    const age = Date.now() - new Date(await dialog.locator('time').getAttribute('datetime')).getTime();
    expect(age).toBeGreaterThanOrEqual(0);
    expect(age).toBeLessThan(240_000);
    await c.page.screenshot({ path: join(shotsDir, 'p8-detail.png') });
    await dialog.getByRole('link', { name: 'View expense' }).click();
    await expect(c.page.getByRole('heading', { name: 'Sunset boat ride' })).toBeVisible();
    // A viewer doesn't learn whom else the admin invited by address.
    expect(JSON.stringify(await get(request, C, `/trips/${tripId}/activities`))).not.toContain('@example.com');
    await c.context.close();
  });

  await test.step('14. anyone else is kept out', async () => {
    const x = await session(browser, X);
    await x.page.goto(`/trips/${tripId}/activity`);
    await expect(x.page.getByText('Trip not found')).toBeVisible();
    const { items } = await get(request, A, `/trips/${tripId}/activities`);
    for (const path of [`/trips/${tripId}/activities`, `/activities/${items[0].id}`]) {
      expect((await request.get(`/api/v1${path}`, { headers: headers[X.email] })).status()).toBe(404);
      expect((await request.get(`/api/v1${path}`)).status()).toBe(401);
    }
    expect((await get(request, X, '/users/me/activities')).items.every((e) => e.category === 'account')).toBe(true);
    for (const method of ['delete', 'patch', 'put']) {
      expect([404, 405]).toContain((await request[method](`/api/v1/activities/${items[0].id}`, { headers: headers[A.email], data: {} })).status());
    }
    await x.context.close();
  });
  await a.context.close();
  await b.context.close();
});

test('live: what one person does appears on another screen, once, and nowhere else', async ({ browser, request }) => {
  test.setTimeout(90_000);
  const [b, c, x] = [await session(browser, B), await session(browser, C), await session(browser, X)];
  await openActivity(b.page);
  await openActivity(c.page, '?category=expense');
  await expect(entry(c.page, /added “Boat ride”/)).toBeVisible();
  const before = await feed(b.page).getByRole('button', { name: /Show details/ }).count();
  await post(request, A, `/trips/${tripId}/expenses`, {
    title: 'Live lunch', amount_minor: 30_000, category_id: 'food_dining', expense_date: iso(0),
    payers: [{ user_id: ids[A.email], amount_minor: 30_000 }], participants: [{ user_id: ids[A.email] }, { user_id: ids[B.email] }],
  });
  // Well under the 30 s polling interval: this came over the live connection.
  await expect(entry(b.page, /added “Live lunch” \(₹300\.00\)/)).toBeVisible({ timeout: 6000 });
  await expect(entry(c.page, /Live lunch/)).toBeVisible({ timeout: 6000 });
  await expect(feed(b.page).getByRole('button', { name: /Show details/ })).toHaveCount(before + 1);
  const events = b.received.filter((m) => m.includes('"activity.created"'));
  expect(events).toHaveLength(1);
  expect(Object.keys(JSON.parse(events[0]).data).sort()).toEqual(['action_type', 'activity_id', 'category', 'created_at', 'trip_id']);
  expect(x.received.filter((m) => m.includes('activity.created'))).toEqual([]);
  for (const s of [b, c, x]) await s.context.close();
});

test('a dropped connection catches up; without one, polling does', async ({ browser, request }) => {
  test.setTimeout(150_000);
  const b = await session(browser, B);
  const connections = [];
  await b.page.routeWebSocket(/\/api\/v1\/ws/, (ws) => {
    ws.connectToServer();
    connections.push(ws);
  });
  await openActivity(b.page);
  await expect.poll(() => connections.length).toBeGreaterThan(0);
  await expect(entry(b.page, /Live lunch/)).toBeVisible();
  await b.page.waitForTimeout(1500);
  const had = connections.length;
  await connections.at(-1).close({ code: 1012 });
  await request.patch(`/api/v1/trips/${tripId}`, { headers: headers[A.email], data: { destination: 'Badami, India' } });
  await expect.poll(() => connections.length, { timeout: 10_000 }).toBeGreaterThan(had);
  await expect(entry(b.page, /changed the trip's destination/)).toContainText('was Hampi, India now Badami, India', { timeout: 10_000 });
  await b.context.close();

  const context = await browser.newContext();
  const page = await context.newPage();
  await page.routeWebSocket(/\/api\/v1\/ws/, (ws) => ws.close({ code: 1011 })); // no live connection at all
  await login(page, C);
  await openActivity(page);
  await expect(entry(page, /changed the trip's destination/)).toBeVisible();
  await request.patch(`/api/v1/trips/${tripId}`, { headers: headers[A.email], data: { estimated_budget: '50000' } });
  await expect(entry(page, /changed the trip's budget/)).toContainText('₹50,000.00', { timeout: 40_000 });
  await context.close();
});

test('filters, search, sorting and paging ask the server and survive a refresh', async ({ browser, request }) => {
  test.setTimeout(120_000);
  for (let n = 1; n <= 35; n += 1) {
    await request.patch(`/api/v1/trips/${tripId}`, { headers: headers[A.email], data: { description: `Draft ${n}` } });
  }
  const b = await session(browser, B);
  await openActivity(b.page);
  const details = feed(b.page).getByRole('button', { name: /Show details/ });
  const total = Number(dbQuery(`SELECT COUNT(*) AS n FROM trip_activities WHERE trip_id = '${sqlId(tripId)}'`)[0].n);
  expect(total).toBeGreaterThan(45);
  await expect(details).toHaveCount(30);
  await b.page.getByRole('button', { name: 'Show more' }).click();
  await expect(details).toHaveCount(total);
  await expect(b.page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
  await expect(details.last()).toContainText('created the trip');

  await b.page.getByLabel('Sort activity').selectOption('oldest');
  await expect(details.first()).toContainText('created the trip');
  await b.page.getByRole('button', { name: 'Expenses', exact: true }).click();
  await b.page.getByRole('searchbox', { name: 'Search activity' }).fill('lunch');
  await expect(details).toHaveCount(1);
  await expect(details).toContainText('Live lunch');
  await b.page.reload();
  await expect(details).toHaveCount(1);
  await expect(b.page.getByRole('button', { name: 'Expenses', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(b.page.getByRole('searchbox', { name: 'Search activity' })).toHaveValue('lunch');

  await b.page.getByRole('button', { name: 'Clear filters' }).first().click();
  await b.page.getByRole('button', { name: /^Filters/ }).click();
  await b.page.getByLabel('Person').selectOption({ label: 'Chirag Viewer' });
  await expect(details).toHaveCount(1); // accepting; the invitation's address is the admins' business
  await expect(details).toContainText('Chirag Viewer accepted the invitation and joined as Viewer');
  await b.page.getByLabel('Person').selectOption({ label: 'Anyone' });
  await b.page.getByLabel('Action').selectOption({ label: 'Payment confirmed' });
  await expect(details).toHaveCount(1);
  await b.page.getByLabel('From', { exact: true }).fill(iso(1));
  await expect(b.page.getByText('Nothing matches')).toBeVisible();
  await b.page.getByLabel('From', { exact: true }).fill(iso(-1));
  await b.page.getByLabel('To', { exact: true }).fill(iso(0));
  await expect(details).toHaveCount(1);
  await b.context.close();
});

test('account history is private', async ({ browser, request }) => {
  const { page, context } = await session(browser, C);
  const res = await request.patch('/api/v1/users/me', { headers: headers[C.email], data: { full_name: 'Chirag Renamed' } });
  expect(res.status()).toBe(200);
  await page.goto('/profile');
  await page.getByRole('link', { name: 'My activity' }).click();
  await expect(entry(page, /changed the profile name/)).toContainText('was Chirag Viewer now Chirag Renamed');
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  await expect(feed(page).getByRole('button', { name: /Show details/ })).toHaveCount(3);
  const own = (await get(request, C, '/users/me/activities?category=account')).items;
  for (const item of own) {
    for (const who of [A, X]) expect((await request.get(`/api/v1/activities/${item.id}`, { headers: headers[who.email] })).status()).toBe(404);
  }
  expect((await get(request, A, `/trips/${tripId}/activities?category=account`)).items).toEqual([]);
  // The past keeps the name people had then.
  const then = (await get(request, A, `/trips/${tripId}/activities?action=invitation_accepted`)).items.find((e) => e.actor.id === ids[C.email]);
  expect(then.actor.full_name).toBe('Chirag Viewer');
  await context.close();
});

test('fits every screen, and works from the keyboard', async ({ browser }) => {
  test.setTimeout(180_000);
  const { page, context } = await session(browser, B);
  for (const [width, height] of [[320, 568], [375, 667], [430, 932], [768, 1024], [1024, 768], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    for (const path of [`/trips/${tripId}/activity?from=2020-01-01`, '/profile/activity']) {
      await page.goto(path);
      await expect(feed(page).getByRole('button', { name: /Show details/ }).first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${path} @ ${width}`).toBeLessThanOrEqual(0);
      await page.screenshot({ path: join(shotsDir, `p8-${width}-${path.startsWith('/profile') ? 'mine' : 'trip'}.png`) });
    }
    await page.goto(`/trips/${tripId}/activity?q=participants`);
    const opener = feed(page).getByRole('button', { name: /changed the participants and split/ });
    await opener.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Activity details' });
    await expect(dialog.getByText('What changed')).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: join(shotsDir, `p8-${width}-detail.png`) });
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  }
  await context.close();
});

test('leaving and deleting: access ends, the record stays', async ({ browser, request }) => {
  const b = await session(browser, B);
  await openActivity(b.page);
  const [latest] = (await get(request, B, `/trips/${tripId}/activities`)).items;
  const members = await get(request, A, `/trips/${tripId}/members`);
  const row = members.items.find((m) => m.user.id === ids[B.email]);
  expect((await request.delete(`/api/v1/trips/${tripId}/members/${row.id}`, { headers: headers[A.email] })).status()).toBe(204);
  await expect(feed(b.page)).toHaveCount(0, { timeout: 6000 }); // sent away from the open page
  expect((await request.get(`/api/v1/activities/${latest.id}`, { headers: headers[B.email] })).status()).toBe(404);
  const theirs = (await get(request, A, `/trips/${tripId}/activities?member_id=${ids[B.email]}`)).items;
  expect(theirs[0]).toMatchObject({ action: 'member_removed', target: { full_name: B.name } });
  await b.context.close();

  const count = () => Number(dbQuery(`SELECT COUNT(*) AS n FROM trip_activities WHERE trip_id = '${sqlId(tripId)}'`)[0].n);
  const before = count();
  expect((await request.delete(`/api/v1/trips/${tripId}`, { headers: headers[A.email] })).status()).toBe(204);
  expect(count()).toBe(before + 1);
  const a = await session(browser, A);
  await a.page.goto('/profile/activity');
  const farewell = entry(a.page, /deleted the trip/);
  await expect(farewell).toContainText('Deleted since');
  await expect(farewell.getByRole('link')).toHaveCount(0);
  await farewell.getByRole('button').click();
  await expect(a.page.getByRole('dialog')).toContainText('can’t be opened any more');
  await a.context.close();
});
