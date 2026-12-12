import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { dbQuery, e2eDatabase } from './db.mjs';
import { waitForLink } from './mailbox.js';

// Phase 6: trip balances and settlements, end to end, using the four-member
// example from the spec. Every scenario checks the rows the backend wrote
// (settlements, trip_activities, expense_splits) as well as the UI. Runs on the
// isolated E2E database (SQLite, or a throwaway PostgreSQL schema).
const PASSWORD = 'Sup3r$ecret!';
const stamp = Date.now();
const user = (key, name) => ({ name, email: `${key}.p6.${stamp}@example.com` });
const A = user('asha', 'Asha Admin');
const B = user('bina', 'Bina Member');
const C = user('chirag', 'Chirag Member');
const D = user('dev', 'Dev Member');
const PEOPLE = [A, B, C, D];
const shotsDir = join(dirname(fileURLToPath(import.meta.url)), '.tmp', 'screens');
mkdirSync(shotsDir, { recursive: true });
const DB_KIND = e2eDatabase().kind;

const iso = (offsetDays) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const sqlId = (id) => {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('bad id');
  return DB_KIND === 'sqlite' ? id.replaceAll('-', '') : id;
};
const rupees = (minor) => {
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / 100).toLocaleString('en-IN');
  return `₹${whole}.${String(abs % 100).padStart(2, '0')}`;
};

async function createVerifiedUser(request, { name, email }) {
  const res = await request.post('/api/v1/auth/register', {
    data: { full_name: name, email, password: PASSWORD, confirm_password: PASSWORD },
  });
  expect(res.status()).toBe(201);
  const link = await waitForLink({ to: email, subject: 'verify', path: '/verify-email' });
  const token = new URL(link).searchParams.get('token');
  expect((await request.post('/api/v1/auth/verify-email', { data: { token } })).status()).toBe(200);
}

async function apiToken(request, email) {
  const res = await request.post('/api/v1/auth/login', { data: { email, password: PASSWORD, remember_me: false } });
  expect(res.status()).toBe(200);
  return { Authorization: `Bearer ${(await res.json()).access_token}` };
}

async function login(page, email) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

const headers = {};
const ids = {};
const byId = {};
let tripId;

const settlementsUrl = () => `/trips/${tripId}/settlements`;
const card = (page, person) => page.getByTestId(`balance-${ids[person.email]}`);

/** Adjusted balances straight from the database: SUM(expense nets) + confirmed payments. */
function dbBalances() {
  const t = sqlId(tripId);
  const nets = dbQuery(
    `SELECT s.user_id AS uid, SUM(s.net_amount_minor) AS net FROM expense_splits s JOIN expenses e ON e.id = s.expense_id
     WHERE e.trip_id = '${t}' AND e.status = 'active' GROUP BY s.user_id`,
  );
  const paid = dbQuery(`SELECT payer_id AS uid, SUM(amount_minor) AS amt FROM settlements WHERE trip_id = '${t}' AND status = 'confirmed' GROUP BY payer_id`);
  const got = dbQuery(`SELECT receiver_id AS uid, SUM(amount_minor) AS amt FROM settlements WHERE trip_id = '${t}' AND status = 'confirmed' GROUP BY receiver_id`);
  const norm = (uid) => String(uid).replaceAll('-', '');
  const out = Object.fromEntries(PEOPLE.map((p) => [p.email, 0]));
  const emailOf = Object.fromEntries(PEOPLE.map((p) => [ids[p.email].replaceAll('-', ''), p.email]));
  nets.forEach((r) => (out[emailOf[norm(r.uid)]] += Number(r.net)));
  paid.forEach((r) => (out[emailOf[norm(r.uid)]] += Number(r.amt)));
  got.forEach((r) => (out[emailOf[norm(r.uid)]] -= Number(r.amt)));
  return out;
}
const settlementRows = () =>
  dbQuery(
    `SELECT id, payer_id, receiver_id, amount_minor, status, rejection_reason, confirmed_at, payment_method, reference
     FROM settlements WHERE trip_id = '${sqlId(tripId)}' ORDER BY created_at`,
  ).map((r) => ({ ...r, amount_minor: Number(r.amount_minor) }));
const activityActions = () =>
  dbQuery(`SELECT action FROM trip_activities WHERE trip_id = '${sqlId(tripId)}' AND settlement_id IS NOT NULL ORDER BY created_at`).map((r) => r.action);

async function suggestionsApi(request, who = A) {
  const res = await request.get(`/api/v1/trips/${tripId}/settlement-recommendations`, { headers: headers[who.email] });
  expect(res.status()).toBe(200);
  return (await res.json()).items;
}

async function expectCardsMatchDatabase(page) {
  const balances = dbBalances();
  for (const p of PEOPLE) {
    const v = balances[p.email];
    const c = card(page, p);
    if (v === 0) await expect(c).toContainText('Settled');
    else await expect(c).toContainText(`${v > 0 ? '+' : '−'}${rupees(v)}`);
    await expect(c).toContainText(v > 0 ? 'Gets back' : v < 0 ? 'Owes' : 'Nothing to pay or receive');
  }
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request }) => {
  for (const u of PEOPLE) await createVerifiedUser(request, u);
  for (const u of PEOPLE) headers[u.email] = await apiToken(request, u.email);
  const res = await request.post('/api/v1/trips', {
    headers: headers[A.email],
    data: { name: 'Settle Up Trip', destination: 'Manali, India', cover_id: 'cover-mountains', start_date: iso(-2), end_date: iso(3) },
  });
  expect(res.status()).toBe(201);
  tripId = (await res.json()).id;
  for (const u of [B, C, D]) {
    const inv = await request.post(`/api/v1/trips/${tripId}/invitations`, { headers: headers[A.email], data: { emails: [u.email], role: 'member' } });
    expect(inv.status()).toBe(200);
    const link = await waitForLink({ to: u.email, subject: 'invited you', path: '/invite' });
    const token = new URL(link).searchParams.get('token');
    expect((await request.post('/api/v1/invitations/accept', { headers: headers[u.email], data: { token } })).status()).toBe(200);
  }
  for (const u of PEOPLE) {
    ids[u.email] = (await (await request.get('/api/v1/users/me', { headers: headers[u.email] })).json()).id;
    byId[ids[u.email]] = u;
  }
  // The spec's four expenses (created through the real API; the expense UI is covered by Phases 4-5).
  const expense = async (payer, people, amount, title) => {
    const r = await request.post(`/api/v1/trips/${tripId}/expenses`, {
      headers: headers[payer.email],
      data: {
        title,
        amount_minor: amount,
        category_id: 'food_dining',
        expense_date: iso(0),
        payers: [{ user_id: ids[payer.email], amount_minor: amount }],
        participants: people.map((p) => ({ user_id: ids[p.email] })),
      },
    });
    expect(r.status(), await r.text()).toBe(201);
  };
  await expense(A, [A, B, C, D], 200000, 'E1 Hotel');
  await expense(B, [A, B, C], 120000, 'E2 Dinner');
  await expense(C, [A, C, D], 80000, 'E3 Cab');
  await expense(D, [A, B, D], 200000, 'E4 Rafting');
});

test('Scenario 1: balances from the persisted allocations of the four-member example', async ({ page }) => {
  const balances = dbBalances();
  expect(Object.values(balances).reduce((s, v) => s + v, 0)).toBe(0);
  // E3/E4 thirds: the spec's "₹400 each" for E3 can't add up to ₹800; the saved split is 266.67/266.67/266.66.
  const e3 = dbQuery(
    `SELECT s.share_amount_minor AS share FROM expense_splits s JOIN expenses e ON e.id = s.expense_id
     WHERE e.trip_id = '${sqlId(tripId)}' AND e.title = 'E3 Cab' ORDER BY s.share_amount_minor`,
  ).map((r) => Number(r.share));
  expect(e3).toEqual([26666, 26667, 26667]);
  expect(Math.abs(balances[A.email] - 16667)).toBeLessThanOrEqual(1);
  expect(Math.abs(balances[B.email] + 36667)).toBeLessThanOrEqual(1);
  expect(Math.abs(balances[C.email] + 36667)).toBeLessThanOrEqual(1);
  expect(Math.abs(balances[D.email] - 56667)).toBeLessThanOrEqual(1);

  await login(page, A.email);
  await page.goto(settlementsUrl());
  await expect(page.getByRole('heading', { name: 'Settlements', level: 2 })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Trip sections' }).getByRole('link', { name: 'Settlements' })).toHaveAttribute('aria-current', 'page');
  await expectCardsMatchDatabase(page);
  await expect(card(page, A)).toContainText('₹2,000.00'); // paid
  await expect(page.getByRole('region', { name: 'Balance summary' })).toContainText(rupees(-(balances[B.email] + balances[C.email])));

  const plan = await suggestionsApi(page.request);
  expect(plan.length).toBeGreaterThanOrEqual(2);
  expect(plan.length).toBeLessThanOrEqual(3); // 2 debtors + 2 creditors - 1
  const list = page.getByRole('list', { name: 'Suggested payments' });
  await expect(list.getByRole('listitem')).toHaveCount(plan.length);
  for (const item of plan) await expect(list).toContainText(rupees(item.amount_minor));
  await page.screenshot({ path: join(shotsDir, 'p6-settlements-1440.png'), fullPage: true });
});

test('Scenario 2: a reported payment changes nothing until the receiver confirms it', async ({ browser, request }) => {
  // Two signed-in browsers and ~30 round trips: allow for a remote PostgreSQL (Neon) database.
  if (DB_KIND !== 'sqlite') test.setTimeout(150_000);
  const [first] = await suggestionsApi(request);
  const payer = byId[first.payer.id];
  const receiver = byId[first.receiver.id];
  const before = dbBalances();

  const payerPage = await (await browser.newContext()).newPage();
  await login(payerPage, payer.email);
  await payerPage.goto(settlementsUrl());
  const item = payerPage.getByRole('list', { name: 'Suggested payments' }).getByRole('listitem').filter({ hasText: receiver.name });
  await item.getByRole('button', { name: 'Record payment' }).click();
  const dialog = payerPage.getByRole('dialog', { name: 'Record a payment' });
  await expect(dialog.getByLabel('Who did you pay?')).toHaveValue(first.receiver.id);
  await dialog.getByLabel('Payment method').selectOption('upi');
  await dialog.getByLabel('Reference (optional)').fill(`UTR${stamp}`);
  await dialog.getByRole('button', { name: 'Review' }).click();
  const review = payerPage.getByRole('dialog', { name: 'Check the payment' });
  await expect(review).toContainText(rupees(first.amount_minor));
  await expect(review).toContainText('doesn’t move money');
  await review.getByRole('button', { name: 'Report payment' }).click();
  await expect(payerPage.getByText('Payment reported')).toBeVisible();

  const [row] = settlementRows();
  expect(row).toMatchObject({ amount_minor: first.amount_minor, status: 'pending', payment_method: 'upi', reference: `UTR${stamp}` });
  expect(dbBalances()).toEqual(before); // pending: no balance changes
  await expect(card(payerPage, payer)).toContainText('awaiting confirmation');
  await expect(payerPage.getByRole('list', { name: 'Suggested payments' })).toContainText('Reported, awaiting confirmation');

  // The payer can't confirm their own report.
  const list = await payerPage.request.get(`/api/v1/trips/${tripId}/settlements?status=pending`, { headers: headers[payer.email] });
  const settlementId = (await list.json()).items[0].id;
  ids.reported = settlementId;
  const selfConfirm = await payerPage.request.post(`/api/v1/trips/${tripId}/settlements/${settlementId}/confirm`, { headers: headers[payer.email] });
  expect(selfConfirm.status()).toBe(403);

  // The receiver confirms from "Waiting for your confirmation".
  const receiverPage = await (await browser.newContext()).newPage();
  await login(receiverPage, receiver.email);
  await receiverPage.goto(settlementsUrl());
  const waiting = receiverPage.getByRole('list', { name: 'Payments waiting for your confirmation' });
  await expect(waiting).toContainText(payer.name);
  await waiting.getByRole('button', { name: 'Confirm received' }).click();
  await receiverPage.getByRole('dialog', { name: 'Confirm you received this payment?' }).getByRole('button', { name: 'Yes, I received it' }).click();
  await expect(receiverPage.getByText('Payment confirmed')).toBeVisible();

  expect(settlementRows()[0].status).toBe('confirmed');
  const after = dbBalances();
  expect(after[payer.email]).toBe(before[payer.email] + first.amount_minor);
  expect(after[receiver.email]).toBe(before[receiver.email] - first.amount_minor);
  await expectCardsMatchDatabase(receiverPage);
  expect(activityActions()).toEqual(['settlement_reported', 'settlement_confirmed']);

  // A second confirmation is refused; the record doesn't change.
  const again = await receiverPage.request.post(`/api/v1/trips/${tripId}/settlements/${settlementId}/confirm`, { headers: headers[receiver.email] });
  expect(again.status()).toBe(409);
  expect((await again.json()).error.code).toBe('settlement_not_pending');

  // The payer's open page picks the confirmation up on refresh (polling does the same every 30 s).
  await payerPage.getByRole('button', { name: 'Refresh balances' }).click();
  await expectCardsMatchDatabase(payerPage);
});

test('Scenario 3: a rejected payment is kept with its reason and never counts', async ({ page, request }) => {
  const before = dbBalances();
  const plan = await suggestionsApi(request);
  const item = plan[0];
  const payer = byId[item.payer.id];
  const receiver = byId[item.receiver.id];
  const res = await request.post(`/api/v1/trips/${tripId}/settlements`, {
    headers: { ...headers[payer.email], 'Idempotency-Key': `p6-reject-${stamp}` },
    data: { payer_id: item.payer.id, receiver_id: item.receiver.id, amount_minor: 1000, payment_method: 'cash' },
  });
  expect(res.status()).toBe(201);
  const sid = (await res.json()).id;
  // Retrying with the same key returns the same payment, not a second one.
  const retry = await request.post(`/api/v1/trips/${tripId}/settlements`, {
    headers: { ...headers[payer.email], 'Idempotency-Key': `p6-reject-${stamp}` },
    data: { payer_id: item.payer.id, receiver_id: item.receiver.id, amount_minor: 1000, payment_method: 'cash' },
  });
  expect(retry.status()).toBe(200);
  expect((await retry.json()).id).toBe(sid);
  expect(settlementRows()).toHaveLength(2);

  await login(page, receiver.email);
  await page.goto(settlementsUrl());
  const waiting = page.getByRole('list', { name: 'Payments waiting for your confirmation' });
  await waiting.getByRole('button', { name: 'Reject' }).click();
  const dialog = page.getByRole('dialog', { name: 'Reject this payment?' });
  await dialog.getByLabel('Why are you rejecting it?').fill('Not in my account');
  await dialog.getByRole('button', { name: 'Reject payment' }).click();
  await expect(page.getByText('Payment rejected')).toBeVisible();

  const rejected = settlementRows().find((r) => r.status === 'rejected');
  expect(rejected).toMatchObject({ amount_minor: 1000, rejection_reason: 'Not in my account' });
  expect(dbBalances()).toEqual(before);

  // History filter (kept in the URL).
  await page.goto(`${settlementsUrl()}?status=rejected`);
  const history = page.getByRole('list', { name: 'Payment history' });
  await expect(history.getByRole('listitem')).toHaveCount(1);
  await expect(history).toContainText('Not in my account');
  await expect(history).toContainText('Rejected');
});

test('Scenario 4: the receiver records cash they received (confirmed at once), then everyone settles up', async ({ page, request }) => {
  let plan = await suggestionsApi(request);
  const item = plan[0];
  const receiver = byId[item.receiver.id];
  const payer = byId[item.payer.id];

  await login(page, receiver.email);
  await page.goto(settlementsUrl());
  await page.getByRole('button', { name: 'Record payment' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Record a payment' });
  await dialog.getByRole('radio', { name: 'I received money' }).click();
  await dialog.getByLabel('Who paid you?').selectOption(item.payer.id);
  await dialog.getByLabel('Amount (INR)').fill(`${Math.floor(item.amount_minor / 100)}.${String(item.amount_minor % 100).padStart(2, '0')}`);
  await dialog.getByLabel('Payment method').selectOption('cash');
  await dialog.getByRole('button', { name: 'Review' }).click();
  await expect(page.getByRole('dialog', { name: 'Check the payment' })).toContainText('confirmed straight away');
  await page.getByRole('dialog', { name: 'Check the payment' }).getByRole('button', { name: 'Record payment' }).click();
  await expect(page.getByText('Payment recorded')).toBeVisible();
  const recorded = settlementRows().at(-1);
  expect(recorded).toMatchObject({ status: 'confirmed', amount_minor: item.amount_minor, payment_method: 'cash' });
  expect(recorded.confirmed_at).toBeTruthy();
  expect(activityActions().at(-1)).toBe('settlement_recorded');
  await expect(page.getByRole('list', { name: 'Payment history' })).toContainText(payer.name);

  // Settle the rest through the API exactly as suggested.
  plan = await suggestionsApi(request);
  for (const s of plan) {
    const r = await request.post(`/api/v1/trips/${tripId}/settlements`, {
      headers: headers[byId[s.receiver.id].email],
      data: { payer_id: s.payer.id, receiver_id: s.receiver.id, amount_minor: s.amount_minor, payment_method: 'bank_transfer' },
    });
    expect(r.status(), await r.text()).toBe(201);
  }
  expect(Object.values(dbBalances())).toEqual([0, 0, 0, 0]);
  await page.getByRole('button', { name: 'Refresh balances' }).click();
  await expect(page.getByRole('heading', { name: 'Everyone is settled' })).toBeVisible();
  for (const p of PEOPLE) await expect(card(page, p)).toContainText('Settled');
  expect(await suggestionsApi(request)).toEqual([]);
});

test('Scenario 5: responsive layout without horizontal scrolling', async ({ page }) => {
  await login(page, A.email);
  await page.goto(settlementsUrl());
  await expect(page.getByRole('list', { name: 'Member balances' })).toBeVisible();
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(0);
    await page.screenshot({ path: join(shotsDir, `p6-settlements-${width}.png`), fullPage: true });
  }
});
