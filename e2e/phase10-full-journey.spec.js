import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { dbQuery, e2eDatabase } from './db.mjs';
import { waitForLink } from './mailbox.js';

// Phase 10: the whole product, start to finish, with four people in four
// browsers, every figure compared with the database. Then: what happens when
// the network, the session or somebody's access goes away part-way.
const PASSWORD = 'Sup3r$ecret!';
const stamp = Date.now();
const user = (key, name) => ({ name, email: `${key}.p10.${stamp}@example.com` });
const A = user('asha', 'Asha Admin');
const B = user('bina', 'Bina Member');
const C = user('chirag', 'Chirag Member');
const D = user('dev', 'Dev Member');
const X = user('xavi', 'Xavi Outsider');
const PEOPLE = [A, B, C, D];
const TRIP = 'Phase Ten Trip';
const RENAMED = 'Phase Ten Reunion';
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
const norm = (id) => String(id).replaceAll('-', '');
const rupees = (minor) => `₹${Math.floor(Math.abs(minor) / 100).toLocaleString('en-IN')}.${String(Math.abs(minor) % 100).padStart(2, '0')}`;

const headers = {};
const ids = {};
const pages = {}; // email -> the page that person keeps open throughout
const contexts = [];
let tripId;

async function login(page, { email }) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}
/** A signed-in browser of their own; resolves once its live connection is accepted. */
async function session(browser, who) {
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();
  let live = false;
  page.on('websocket', (ws) => {
    if (ws.url().includes('/api/v1/ws')) ws.on('framereceived', ({ payload }) => String(payload).includes('"ready"') && (live = true));
  });
  await login(page, who);
  await expect.poll(() => live, { message: 'live connection' }).toBe(true);
  return page;
}
async function registerThroughApi(request, u) {
  const res = await request.post('/api/v1/auth/register', { data: { full_name: u.name, email: u.email, password: PASSWORD, confirm_password: PASSWORD } });
  expect(res.status()).toBe(201);
  const token = new URL(await waitForLink({ to: u.email, subject: 'verify', path: '/verify-email' })).searchParams.get('token');
  expect((await request.post('/api/v1/auth/verify-email', { data: { token } })).status()).toBe(200);
}
async function apiSession(request, u) {
  const res = await request.post('/api/v1/auth/login', { data: { email: u.email, password: PASSWORD, remember_me: false } });
  expect(res.status()).toBe(200);
  headers[u.email] = { Authorization: `Bearer ${(await res.json()).access_token}` };
  ids[u.email] = (await (await request.get('/api/v1/users/me', { headers: headers[u.email] })).json()).id;
}
const get = async (request, who, path) => {
  const res = await request.get(`/api/v1${path}`, { headers: headers[who.email] });
  expect(res.status(), path).toBe(200);
  return res.json();
};
const postExpense = (request, who, title, amount, extra = {}) =>
  request.post(`/api/v1/trips/${tripId}/expenses`, {
    headers: { ...headers[who.email], ...extra },
    data: {
      title, amount_minor: amount, category_id: 'food_dining', expense_date: iso(0),
      payers: [{ user_id: ids[who.email], amount_minor: amount }],
      participants: PEOPLE.map((p) => ({ user_id: ids[p.email] })),
    },
  });

const payers = (page) => page.getByRole('region', { name: 'Paid by' });
const participants = (page) => page.getByRole('region', { name: 'Participants' });
const box = (region, person) => region.getByRole('checkbox', { name: new RegExp(person.name) });
const card = (page, person) => page.getByTestId(`balance-${ids[person.email]}`);
const bell = (page) => page.getByRole('button', { name: /^Notifications/ }).first();

async function fillExpense(page, title, amount, category = 'Food & Dining') {
  await page.goto(`/trips/${tripId}/expenses/new`);
  await expect(page.getByRole('heading', { name: 'Add an expense' })).toBeVisible();
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Amount (INR)').fill(amount);
  await page.getByRole('radio', { name: category }).check({ force: true });
}
async function saveExpense(page) {
  await page.getByRole('button', { name: 'Save expense' }).click();
  await expect(page).toHaveURL(new RegExp(`/trips/${tripId}/expenses/[0-9a-f-]{36}$`));
  return page.url().split('/').pop();
}
const expensesTitled = (title) =>
  dbQuery(`SELECT id, status FROM expenses WHERE trip_id = '${sqlId(tripId)}' AND title = '${title}'`);
const splitOf = (id) =>
  Object.fromEntries(
    dbQuery(`SELECT user_id, paid_amount_minor AS paid, share_amount_minor AS share, net_amount_minor AS net FROM expense_splits WHERE expense_id = '${sqlId(id)}'`)
      .map((r) => [norm(r.user_id), { paid: Number(r.paid), share: Number(r.share), net: Number(r.net) }]),
  );
const tripRow = () =>
  dbQuery(`SELECT name, destination, description, status, estimated_budget, version FROM trips WHERE id = '${sqlId(tripId)}'`)[0];

/** Everyone's balance, added up straight from the rows: expense nets, then confirmed payments. */
function dbBalances() {
  const t = sqlId(tripId);
  const out = Object.fromEntries(PEOPLE.map((p) => [p.email, 0]));
  const emailOf = Object.fromEntries(PEOPLE.map((p) => [norm(ids[p.email]), p.email]));
  dbQuery(`SELECT s.user_id AS uid, SUM(s.net_amount_minor) AS n FROM expense_splits s JOIN expenses e ON e.id = s.expense_id
           WHERE e.trip_id = '${t}' AND e.status = 'active' GROUP BY s.user_id`).forEach((r) => (out[emailOf[norm(r.uid)]] += Number(r.n)));
  dbQuery(`SELECT payer_id, receiver_id, amount_minor FROM settlements WHERE trip_id = '${t}' AND status = 'confirmed'`).forEach((r) => {
    out[emailOf[norm(r.payer_id)]] += Number(r.amount_minor);
    out[emailOf[norm(r.receiver_id)]] -= Number(r.amount_minor);
  });
  return out;
}
async function cardsMatchDatabase(page) {
  const balances = dbBalances();
  expect(Object.values(balances).reduce((s, v) => s + v, 0)).toBe(0);
  for (const p of PEOPLE) {
    const v = balances[p.email];
    await expect(card(page, p)).toContainText(v === 0 ? 'Settled' : `${v > 0 ? '+' : '−'}${rupees(v)}`, { timeout: 8000 });
  }
}

test.describe.configure({ mode: 'serial' });

test.afterAll(async () => {
  for (const c of contexts) await c.close();
});

test('1-5. register, create a trip, invite three people, all accept', async ({ browser, request }) => {
  test.setTimeout(180_000);
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();

  await test.step('1. A registers and verifies their email', async () => {
    await page.goto('/register');
    await page.getByLabel('Full name').fill(A.name);
    await page.getByLabel('Email address').fill(A.email);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByLabel('Confirm password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/check-email$/);
    await page.goto(await waitForLink({ to: A.email, subject: 'verify', path: '/verify-email' }));
    await expect(page.getByRole('heading', { name: "You're verified!" })).toBeVisible();
    const row = dbQuery(`SELECT password_hash FROM users WHERE email = '${A.email}'`)[0];
    expect(row.password_hash).toMatch(/^\$argon2id\$/);
    await login(page, A);
  });

  await test.step('2. A creates a trip', async () => {
    await page.goto('/trips/new');
    await page.locator('label', { has: page.getByRole('radio', { name: 'Sunny Beach' }) }).click();
    await page.getByLabel('Trip name').fill(TRIP);
    await page.getByLabel('Destination').fill('Goa, India');
    await page.getByLabel('Start date').fill(iso(-1));
    await page.getByLabel('End date').fill(iso(4));
    await page.getByLabel('Estimated budget (optional)').fill('20000');
    await page.getByRole('button', { name: 'Create trip' }).dblclick(); // an impatient double click
    await expect(page).toHaveURL(/\/trips\/[0-9a-f-]{36}$/);
    tripId = page.url().split('/').pop();
    expect(dbQuery(`SELECT id FROM trips WHERE name = '${TRIP}'`)).toHaveLength(1);
  });

  for (const u of [B, C, D, X]) await registerThroughApi(request, u);
  for (const u of [A, B, C, D, X]) await apiSession(request, u);
  pages[A.email] = page;
  for (const u of [B, C, D]) pages[u.email] = await session(browser, u);

  await test.step('3-4. A invites B, C and D; each sees it arrive and accepts', async () => {
    await page.goto(`/trips/${tripId}/members`);
    for (const u of [B, C, D]) {
      await page.getByRole('button', { name: 'Invite members' }).first().click();
      const dialog = page.getByRole('dialog', { name: 'Invite members' });
      await dialog.getByLabel('Email address').fill(u.email);
      await dialog.getByRole('button', { name: 'Send invitations' }).click();
      await expect(page.getByRole('list', { name: 'Invitation results' }).getByText(u.email)).toBeVisible();
      await page.getByRole('button', { name: 'Done' }).click();
      const theirs = pages[u.email];
      await theirs.getByRole('button', { name: `Accept invitation to ${TRIP}` }).click({ timeout: 8000 });
      await expect(theirs).toHaveURL(new RegExp(`/trips/${tripId}$`));
    }
  });

  await test.step('5. everyone is a member, in the database and on A’s open page', async () => {
    const rows = dbQuery(`SELECT u.email AS email, m.role AS role FROM trip_members m JOIN users u ON u.id = m.user_id WHERE m.trip_id = '${sqlId(tripId)}' AND m.status = 'active'`);
    expect(Object.fromEntries(rows.map((r) => [r.email, r.role]))).toEqual({ [A.email]: 'admin', [B.email]: 'member', [C.email]: 'member', [D.email]: 'member' });
    await expect(page.getByRole('list', { name: 'Trip members' }).getByRole('listitem')).toHaveCount(4, { timeout: 8000 });
  });
});

test('6-9. expenses: one payer, two payers, some of the people', async () => {
  const [a, b, c] = [pages[A.email], pages[B.email], pages[C.email]];

  // 6. A pays for everybody.
  await fillExpense(a, 'Hotel', '4000.01', 'Accommodation');
  const hotel = splitOf(await saveExpense(a));
  expect(Object.keys(hotel)).toHaveLength(4);
  expect(Object.values(hotel).reduce((s, r) => s + r.share, 0)).toBe(400_001); // to the paisa
  expect(hotel[norm(ids[A.email])].paid).toBe(400_001);

  // 7. B adds one that B and C paid between them.
  await fillExpense(b, 'Dinner', '2000');
  await expect(box(payers(b), B)).toBeChecked();
  await box(payers(b), C).check();
  await b.getByLabel(`Amount paid by ${B.name}`).fill('1500');
  await b.getByLabel(`Amount paid by ${C.name}`).fill('500');
  const dinner = splitOf(await saveExpense(b));
  expect(dinner[norm(ids[B.email])]).toEqual({ paid: 150_000, share: 50_000, net: 100_000 });
  expect(dinner[norm(ids[C.email])]).toEqual({ paid: 50_000, share: 50_000, net: 0 });

  // 8-9. C adds one for C and D only.
  await fillExpense(c, 'Scooter', '900', 'Transportation');
  await participants(c).getByRole('button', { name: 'Clear' }).click();
  for (const u of [C, D]) await box(participants(c), u).check();
  const scooter = splitOf(await saveExpense(c));
  expect(Object.keys(scooter).sort()).toEqual([norm(ids[C.email]), norm(ids[D.email])].sort());
  expect(scooter[norm(ids[D.email])].net).toBe(-45_000);
});

test('10-14. balances, a suggested payment, reported, confirmed, balances follow', async ({ request }) => {
  test.setTimeout(90_000);
  for (const u of [A, D]) await pages[u.email].goto(`/trips/${tripId}/settlements`);
  for (const u of [A, D]) await cardsMatchDatabase(pages[u.email]);

  const before = dbBalances();
  const { items } = await get(request, A, `/trips/${tripId}/settlement-recommendations`);
  const plan = items.find((i) => i.payer.id === ids[D.email]);
  expect(plan).toBeTruthy();
  const receiver = PEOPLE.find((p) => ids[p.email] === plan.receiver.id);
  const d = pages[D.email];

  // 12. D reports paying it.
  const item = d.getByRole('list', { name: 'Suggested payments' }).getByRole('listitem').filter({ hasText: receiver.name }).filter({ hasText: rupees(plan.amount_minor) });
  await item.getByRole('button', { name: 'Record payment' }).first().click();
  await d.getByRole('dialog', { name: 'Record a payment' }).getByRole('button', { name: 'Review' }).click();
  await d.getByRole('dialog', { name: 'Check the payment' }).getByRole('button', { name: 'Report payment' }).click();
  await expect(d.getByText('Payment reported')).toBeVisible();
  expect(dbBalances()).toEqual(before); // nothing counts until it's confirmed

  // 13. The receiver confirms.
  const r = pages[receiver.email];
  await r.goto(`/trips/${tripId}/settlements`);
  await r.getByRole('list', { name: 'Payments waiting for your confirmation' }).getByRole('button', { name: 'Confirm received' }).click();
  await r.getByRole('dialog', { name: 'Confirm you received this payment?' }).getByRole('button', { name: 'Yes, I received it' }).click();
  await expect(r.getByText('Payment confirmed')).toBeVisible();

  // 14. Balances: in the database, for the receiver, and live for D.
  expect(dbBalances()).toEqual({
    ...before,
    [D.email]: before[D.email] + plan.amount_minor,
    [receiver.email]: before[receiver.email] - plan.amount_minor,
  });
  await cardsMatchDatabase(r);
  await cardsMatchDatabase(d);
});

test('15-16. notifications, activity, reports and an export agree with the database', async ({ request }) => {
  test.setTimeout(90_000);
  const c = pages[C.email];
  const total = Number(dbQuery(`SELECT SUM(amount_minor) AS n FROM expenses WHERE trip_id = '${sqlId(tripId)}' AND status = 'active'`)[0].n);
  expect(total).toBe(690_001);

  const notes = (await get(request, C, '/notifications')).items.map((n) => JSON.stringify(n)).join('\n');
  expect(notes).toContain('Hotel');
  expect(notes).toContain('Dinner');
  expect(notes).not.toContain('Scooter'); // their own doing
  await bell(c).click();
  await expect(c.getByRole('dialog', { name: 'Notifications' }).getByText(/Dinner/).first()).toBeVisible();
  await c.keyboard.press('Escape');

  const actions = dbQuery(`SELECT action FROM trip_activities WHERE trip_id = '${sqlId(tripId)}'`).map((r) => r.action);
  for (const action of ['trip_created', 'expense_created', 'settlement_reported', 'settlement_confirmed']) expect(actions).toContain(action);
  await c.goto(`/trips/${tripId}/activity`);
  for (const title of ['Hotel', 'Dinner', 'Scooter']) await expect(c.locator('main').getByText(new RegExp(title)).first()).toBeVisible();

  await c.goto(`/trips/${tripId}/reports`);
  await expect(c.getByRole('region', { name: 'Summary' })).toContainText(rupees(total));
  await c.getByRole('button', { name: 'Export CSV' }).click();
  const dialog = c.getByRole('dialog', { name: 'Export CSV' });
  const [download] = await Promise.all([c.waitForEvent('download'), dialog.getByRole('button', { name: /expenses/i }).first().click()]);
  const file = join(shotsDir, '..', 'p10-expenses.csv');
  await download.saveAs(file);
  const text = readFileSync(file, 'utf8');
  for (const title of ['Hotel', 'Dinner', 'Scooter', '4000.01']) expect(text).toContain(title);
});

test('17-18. the admin changes the settings; the members see it without reloading', async ({ request }) => {
  test.setTimeout(90_000);
  const [a, b, d] = [pages[A.email], pages[B.email], pages[D.email]];
  await b.goto(`/trips/${tripId}`);
  await expect(b.getByRole('heading', { level: 1, name: TRIP })).toBeVisible();

  await a.goto(`/trips/${tripId}/settings`);
  await a.getByLabel('End date').fill(iso(-5));
  await a.getByRole('button', { name: 'Save changes' }).click();
  await expect(a.getByText('End date cannot be earlier than the start date')).toBeVisible();

  await a.getByLabel('Trip name').fill(RENAMED);
  await a.getByLabel('Destination').fill('Gokarna, India');
  await a.getByLabel('End date').fill(iso(6));
  await a.getByLabel('Estimated budget (optional)').fill('25000.50');
  await a.getByLabel('Description (optional)').fill('Same people, next beach.');
  await a.getByRole('button', { name: 'Save changes' }).click();
  await expect(a.getByText('Trip updated.')).toBeVisible();
  expect(tripRow()).toMatchObject({ name: RENAMED, destination: 'Gokarna, India', description: 'Same people, next beach.' });
  expect(Number(tripRow().estimated_budget)).toBe(25_000.5);
  await expect(b.getByRole('heading', { level: 1, name: RENAMED })).toBeVisible({ timeout: 8000 }); // live
  await a.reload();
  await expect(a.getByLabel('Trip name')).toHaveValue(RENAMED);
  await a.screenshot({ path: join(shotsDir, 'p10-settings-desktop.png'), fullPage: true });

  // Members can't: not on screen, and not by calling the API.
  await d.goto(`/trips/${tripId}/settings`);
  await expect(d.getByText('Settings are for trip admins')).toBeVisible();
  for (const [who, status] of [[B, 403], [X, 404]]) {
    const { version } = tripRow();
    expect((await request.patch(`/api/v1/trips/${tripId}`, { headers: headers[who.email], data: { version: Number(version), name: 'Mine now' } })).status()).toBe(status);
    expect((await request.post(`/api/v1/trips/${tripId}/archive`, { headers: headers[who.email] })).status()).toBe(status);
    expect((await request.delete(`/api/v1/trips/${tripId}`, { headers: headers[who.email] })).status()).toBe(status);
  }
  expect(tripRow()).toMatchObject({ name: RENAMED, status: 'active' });
});

test('two edits at once: the second is told, and nothing is overwritten', async ({ request }) => {
  const a = pages[A.email];
  await a.goto(`/trips/${tripId}/settings`);
  await a.getByLabel('Description (optional)').fill('My half-typed words');
  const { version } = tripRow();
  const other = await request.patch(`/api/v1/trips/${tripId}`, { headers: headers[A.email], data: { version: Number(version), destination: 'Om Beach, India' } });
  expect(other.status(), await other.text()).toBe(200);
  await expect(a.getByText('Someone else changed this trip')).toBeVisible({ timeout: 8000 });
  await expect(a.getByLabel('Description (optional)')).toHaveValue('My half-typed words');
  expect(tripRow()).toMatchObject({ destination: 'Om Beach, India', description: 'Same people, next beach.' });
  await a.getByRole('button', { name: 'Load latest version' }).click();
  await expect(a.getByLabel('Destination')).toHaveValue('Om Beach, India');
});

test('19-20. archived: read-only everywhere, nothing lost, restorable', async ({ request }) => {
  test.setTimeout(90_000);
  const [a, b] = [pages[A.email], pages[B.email]];
  const balances = dbBalances();
  await b.goto(`/trips/${tripId}`);
  await expect(b.getByRole('heading', { level: 1, name: RENAMED })).toBeVisible();
  await a.goto(`/trips/${tripId}/settings`);
  await a.getByRole('button', { name: 'Archive trip' }).click();
  const dialog = a.getByRole('dialog', { name: 'Archive this trip?' });
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  expect(tripRow().status).toBe('active');
  await a.getByRole('button', { name: 'Archive trip' }).click();
  await dialog.getByRole('button', { name: 'Archive trip' }).click();
  await expect(a.getByText('Trip archived.')).toBeVisible();
  expect(tripRow().status).toBe('archived');
  await expect(b.getByText('Read-only', { exact: true })).toBeVisible({ timeout: 8000 }); // live

  await b.goto(`/trips/${tripId}/expenses/new`);
  await expect(b.getByText('This trip is archived and read-only.')).toBeVisible();
  expect((await postExpense(request, B, 'Too late', 1000)).status()).toBe(409);
  const pay = await request.post(`/api/v1/trips/${tripId}/settlements`, {
    headers: headers[D.email],
    data: { payer_id: ids[D.email], receiver_id: ids[A.email], amount_minor: 100, payment_method: 'cash' },
  });
  expect(pay.status()).toBe(409);
  expect(expensesTitled('Too late')).toHaveLength(0);

  // Still there to look at, for members only.
  await b.goto('/trips/archived');
  await expect(b.getByRole('link', { name: RENAMED }).first()).toBeVisible();
  await b.goto(`/trips/${tripId}/settlements`);
  await cardsMatchDatabase(b);
  expect((await request.get(`/api/v1/trips/${tripId}`, { headers: headers[X.email] })).status()).toBe(404);

  await a.getByRole('button', { name: 'Restore trip' }).first().click();
  await expect(a.getByText('Trip restored.')).toBeVisible();
  expect(tripRow().status).toBe('active');
  expect(dbBalances()).toEqual(balances);
});

test('a lost reply, a retry, a double click and simultaneous repeats save one expense', async ({ request }) => {
  test.setTimeout(90_000);
  const b = pages[B.email];
  const url = /\/api\/v1\/trips\/[^/]+\/expenses$/;

  // The server saves it, but the reply never arrives.
  await fillExpense(b, 'Lost reply', '100');
  await b.route(url, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    await route.fetch();
    return route.abort('connectionreset');
  });
  await b.getByRole('button', { name: 'Save expense' }).click();
  await expect(b.getByText('Not saved').first()).toBeVisible();
  expect(expensesTitled('Lost reply')).toHaveLength(1);
  await b.unroute(url);
  await expect(b.getByLabel('Title')).toHaveValue('Lost reply'); // nothing typed was lost
  await saveExpense(b);
  expect(expensesTitled('Lost reply')).toHaveLength(1);

  await fillExpense(b, 'Double click', '100');
  await b.getByRole('button', { name: 'Save expense' }).dblclick();
  await expect(b).toHaveURL(/\/expenses\/[0-9a-f-]{36}$/);
  expect(expensesTitled('Double click')).toHaveLength(1);

  const key = { 'Idempotency-Key': `p10-${stamp}-repeat` };
  const replies = await Promise.all([1, 2, 3, 4].map(() => postExpense(request, B, 'Repeated', 100, key)));
  for (const r of replies) expect([200, 201]).toContain(r.status());
  expect(new Set((await Promise.all(replies.map((r) => r.json()))).map((e) => e.id)).size).toBe(1);
  expect(expensesTitled('Repeated')).toHaveLength(1);
});

test('offline: says so, saves nothing, signs nobody out, and recovers', async () => {
  test.setTimeout(120_000);
  const d = pages[D.email];
  await fillExpense(d, 'Typed offline', '250');
  await d.context().setOffline(true);
  await expect(d.getByText("You're offline.", { exact: false })).toBeVisible();
  await d.getByRole('button', { name: 'Save expense' }).click();
  await expect(d.getByText('Not saved').first()).toBeVisible({ timeout: 30_000 });
  expect(expensesTitled('Typed offline')).toHaveLength(0);
  await expect(d.getByLabel('Title')).toHaveValue('Typed offline');
  await d.context().setOffline(false);
  await expect(d.getByText("You're offline.", { exact: false })).toBeHidden();
  await saveExpense(d);
  expect(expensesTitled('Typed offline')).toHaveLength(1);

  // Opening the app while the API is down doesn't sign anyone out.
  await d.route('**/api/v1/**', (route) => route.abort('connectionrefused'));
  await d.goto('/dashboard');
  await expect(d.getByRole('heading', { name: "We can't reach Tripzy" })).toBeVisible({ timeout: 30_000 });
  await d.unroute('**/api/v1/**');
  await d.getByRole('button', { name: 'Try again' }).click();
  await expect(d.getByRole('heading', { name: /Welcome back, Dev/ })).toBeVisible();
});

test('an expired access token is renewed unnoticed; a session that is gone ends', async ({ browser }) => {
  test.setTimeout(90_000);
  const page = await session(browser, C);
  // The next API call is refused, as when a token has expired: renewed and retried.
  let calls = 0;
  await page.route((u) => u.pathname === '/api/v1/trips', (route) => {
    calls += 1;
    if (calls > 1) return route.fallback();
    return route.fulfill({ status: 401, json: { error: { code: 'token_expired', message: 'Expired' } } });
  });
  await page.getByRole('navigation', { name: 'Main' }).first().getByRole('link', { name: 'Trips' }).click();
  await expect(page).toHaveURL(/\/trips$/); // the dashboard lists the trip too
  await expect.poll(() => calls).toBeGreaterThan(1);
  await expect(page.getByRole('link', { name: RENAMED }).first()).toBeVisible();

  // Without its cookie the session is really over.
  await page.context().clearCookies();
  await page.reload();
  await expect(page).toHaveURL(/\/login/);
  await page.context().close();
});

test('a removed member loses the trip at once, mid-task, and nothing they send is accepted', async ({ request }) => {
  const b = pages[B.email];
  await fillExpense(b, 'After removal', '100');
  const row = (await get(request, A, `/trips/${tripId}/members`)).items.find((m) => m.user.id === ids[B.email]);
  expect([200, 204]).toContain((await request.delete(`/api/v1/trips/${tripId}/members/${row.id}`, { headers: headers[A.email] })).status());
  await expect(b.getByRole('heading', { name: 'Add an expense' })).toHaveCount(0, { timeout: 8000 });
  expect((await postExpense(request, B, 'After removal', 100)).status()).toBe(404);
  expect(expensesTitled('After removal')).toHaveLength(0);
  for (const path of ['', '/members', '/expenses', '/balances', '/activity', '/reports/summary']) {
    expect((await request.get(`/api/v1/trips/${tripId}${path}`, { headers: headers[B.email] })).status(), path).toBe(404);
  }
  // Their past expenses still count.
  expect(Object.values(dbBalances()).reduce((s, v) => s + v, 0)).toBe(0);
});

test('a trip that does not exist says so', async ({ browser }) => {
  const page = await session(browser, D);
  await page.goto('/trips/00000000-0000-4000-8000-000000000000');
  await expect(page.locator('main')).toContainText(/not found|couldn.t find|doesn.t exist/i);
  await page.context().close();
});
