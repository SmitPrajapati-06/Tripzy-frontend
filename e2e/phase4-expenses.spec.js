import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { dbQuery, e2eDatabase } from './db.mjs';
import { waitForLink } from './mailbox.js';

// Runs against the isolated E2E backend (fresh SQLite DB, or a throwaway
// PostgreSQL schema when E2E_PG_URL/E2E_PG_SCHEMA are set; see e2e/db.mjs).
// Database assertions read the real rows the UI wrote.
const PASSWORD = 'Sup3r$ecret!';
const stamp = Date.now();
const user = (key, name) => ({ name, email: `${key}.p4.${stamp}@example.com` });
const A = user('asha', 'Asha Admin');
const B = user('bina', 'Bina Member');
const C = user('chirag', 'Chirag Member');
const D = user('dia', 'Dia Viewer');
const E = user('esha', 'Esha Member');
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

async function assertNoHorizontalScroll(page, label) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `${label} overflows horizontally`).toBeLessThanOrEqual(innerWidth);
}

const headers = {};
const ids = {};
let tripId;

const payersRegion = (page) => page.getByRole('region', { name: 'Paid by' });
const participantsRegion = (page) => page.getByRole('region', { name: 'Participants' });
const personBox = (region, person) => region.getByRole('checkbox', { name: new RegExp(person.name) });

async function startExpense(page, { title, amount, category = 'Food & Dining' }) {
  await page.goto(`/trips/${tripId}/expenses/new`);
  await expect(page.getByRole('heading', { name: 'Add an expense' })).toBeVisible();
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Amount (INR)').fill(amount);
  await page.getByRole('radio', { name: category }).check({ force: true });
}

async function saveNew(page) {
  await page.getByRole('button', { name: 'Save expense' }).click();
  await expect(page).toHaveURL(new RegExp(`/trips/${tripId}/expenses/[0-9a-f-]{36}$`));
  return page.url().split('/').pop();
}

const expenseRow = (id) =>
  dbQuery(`SELECT amount_minor, currency, category_id, status, split_type, title FROM expenses WHERE id = '${sqlId(id)}'`)[0];
const payerRows = (id) =>
  dbQuery(
    `SELECT u.email AS email, p.paid_amount_minor AS amount FROM expense_payers p JOIN users u ON u.id = p.user_id WHERE p.expense_id = '${sqlId(id)}' ORDER BY u.email`,
  );
const participantEmails = (id) =>
  dbQuery(
    `SELECT u.email AS email FROM expense_participants p JOIN users u ON u.id = p.user_id WHERE p.expense_id = '${sqlId(id)}' ORDER BY u.email`,
  ).map((r) => r.email);

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request }) => {
  for (const u of [A, B, C, D, E]) await createVerifiedUser(request, u);
  for (const u of [A, B, C, D, E]) headers[u.email] = await apiToken(request, u.email);
  const res = await request.post('/api/v1/trips', {
    headers: headers[A.email],
    data: { name: 'Goa Expense Run', destination: 'Goa, India', cover_id: 'cover-beach', start_date: iso(-2), end_date: iso(3) },
  });
  expect(res.status()).toBe(201);
  tripId = (await res.json()).id;
  // Invite B, C, D (viewer) and E; everyone accepts (the invitation UI itself is covered by Phase 3).
  for (const [u, role] of [[B, 'member'], [C, 'member'], [D, 'viewer'], [E, 'member']]) {
    const inv = await request.post(`/api/v1/trips/${tripId}/invitations`, { headers: headers[A.email], data: { emails: [u.email], role } });
    expect(inv.status()).toBe(200);
    const link = await waitForLink({ to: u.email, subject: 'invited you', path: '/invite' });
    const token = new URL(link).searchParams.get('token');
    expect((await request.post('/api/v1/invitations/accept', { headers: headers[u.email], data: { token } })).status()).toBe(200);
  }
  for (const u of [A, B, C, D, E]) {
    ids[u.email] = (await (await request.get('/api/v1/users/me', { headers: headers[u.email] })).json()).id;
  }
});

test('Scenario 1: basic expense (add, list, refresh, stored in the database)', async ({ page }) => {
  await login(page, A.email);
  await page.goto(`/trips/${tripId}`);
  await page.getByRole('navigation', { name: 'Trip sections' }).getByRole('link', { name: 'Expenses' }).click();
  await expect(page.getByText('No expenses yet')).toBeVisible();
  await page.getByRole('link', { name: 'Add the first expense' }).click();

  await page.getByLabel('Title').fill('Dinner at Thalassa');
  await page.getByLabel('Amount (INR)').fill('2000');
  await page.getByRole('radio', { name: 'Food & Dining' }).check({ force: true });
  // The signed-in user is the default payer; everyone is selected as a participant.
  await expect(personBox(payersRegion(page), A)).toBeChecked();
  await expect(personBox(participantsRegion(page), D)).toBeChecked();
  await personBox(participantsRegion(page), D).uncheck();
  await personBox(participantsRegion(page), E).uncheck();
  await expect(participantsRegion(page).getByText('3 of 5 selected')).toBeVisible();
  const id = await saveNew(page);
  ids.dinner = id;
  await expect(page.getByText('Expense added')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dinner at Thalassa' })).toBeVisible();

  await page.goto(`/trips/${tripId}/expenses`);
  await expect(page.getByRole('link', { name: /Dinner at Thalassa/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('link', { name: /Dinner at Thalassa/ })).toContainText('₹2,000.00');
  await expect(page.getByRole('region', { name: 'Expense summary' })).toContainText('₹2,000.00');

  expect(expenseRow(id)).toMatchObject({ amount_minor: 200000, currency: 'INR', category_id: 'food_dining', status: 'active', split_type: 'equal' });
  expect(payerRows(id)).toEqual([{ email: A.email, amount: 200000 }]);
  expect(participantEmails(id)).toEqual([A.email, B.email, C.email].sort());
});

test('Scenario 2: multiple payers must add up', async ({ page }) => {
  await login(page, A.email);
  await startExpense(page, { title: 'Beach hut stay', amount: '5000', category: 'Accommodation' });
  await personBox(payersRegion(page), B).check();
  await page.getByLabel('Amount paid by Asha Admin').fill('3000');
  await expect(payersRegion(page)).toContainText('₹3,000.00 of ₹5,000.00 allocated.');
  await expect(payersRegion(page)).toContainText('₹2,000.00 remaining.');
  // Submitting now is blocked with a clear explanation.
  await page.getByRole('button', { name: 'Save expense' }).click();
  await expect(page.getByText(/₹2,000.00 still to assign/).first()).toBeVisible();
  await expect(page).toHaveURL(/\/expenses\/new$/);
  await page.getByRole('button', { name: 'Give Bina Member the remaining amount' }).click();
  await expect(page.getByLabel('Amount paid by Bina Member')).toHaveValue('2000');
  await expect(payersRegion(page)).toContainText('₹5,000.00 of ₹5,000.00 allocated.');
  const id = await saveNew(page);
  ids.hut = id;
  await expect(page.getByRole('region', { name: 'Paid by' })).toContainText('₹3,000.00');
  expect(payerRows(id)).toEqual([
    { email: A.email, amount: 300000 },
    { email: B.email, amount: 200000 },
  ].sort((x, y) => x.email.localeCompare(y.email)));
  expect(payerRows(id).reduce((s, p) => s + p.amount, 0)).toBe(expenseRow(id).amount_minor);
});

test('Scenario 3: selective participants (3 of 5 members)', async ({ page }) => {
  await login(page, A.email);
  await startExpense(page, { title: 'Parasailing', amount: '4500', category: 'Activities & Adventure' });
  await participantsRegion(page).getByRole('button', { name: 'Clear' }).click();
  await expect(participantsRegion(page).getByText('0 of 5 selected')).toBeVisible();
  for (const u of [A, C, E]) await personBox(participantsRegion(page), u).check();
  const id = await saveNew(page);
  await expect(page.getByRole('region', { name: 'Split between' })).toContainText('3 people');
  expect(participantEmails(id)).toEqual([A.email, C.email, E.email].sort());
  for (const excluded of [B.email, D.email]) expect(participantEmails(id)).not.toContain(excluded);
});

test('Scenario 4: edit amount, payers and participants (persisted, audited)', async ({ page }) => {
  await login(page, A.email);
  await page.goto(`/trips/${tripId}/expenses/${ids.dinner}`);
  await page.getByRole('link', { name: 'Edit expense' }).click();
  await expect(page.getByRole('heading', { name: 'Edit expense' })).toBeVisible();
  await expect(page.getByLabel('Amount (INR)')).toHaveValue('2000');
  await page.getByLabel('Amount (INR)').fill('3000');
  await personBox(payersRegion(page), B).check();
  await page.getByLabel('Amount paid by Asha Admin').fill('2000');
  await page.getByLabel('Amount paid by Bina Member').fill('1000');
  await personBox(participantsRegion(page), C).uncheck();
  await personBox(participantsRegion(page), D).check();
  await page.getByRole('button', { name: 'Save changes' }).click();

  const dialog = page.getByRole('dialog', { name: 'Update financial details?' });
  await expect(dialog).toContainText('₹2,000.00 → ₹3,000.00');
  await dialog.getByRole('button', { name: 'Yes, update' }).click();
  await expect(page.getByText('Expense updated')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/expenses/${ids.dinner}$`));

  await page.reload();
  await expect(page.getByText('₹3,000.00').first()).toBeVisible();
  await expect(page.getByRole('region', { name: 'Paid by' })).toContainText('Bina Member');
  await expect(page.getByRole('region', { name: 'Split between' })).toContainText('Dia Viewer');
  await expect(page.getByRole('region', { name: 'Split between' })).not.toContainText('Chirag Member');
  const history = page.getByRole('region', { name: 'History' });
  await expect(history).toContainText('Asha Admin updated “Dinner at Thalassa”');
  await expect(history).toContainText('₹2,000.00 → ₹3,000.00');
  await expect(history).toContainText('added Dia Viewer; removed Chirag Member');

  expect(expenseRow(ids.dinner).amount_minor).toBe(300000);
  expect(payerRows(ids.dinner)).toEqual(
    [
      { email: A.email, amount: 200000 },
      { email: B.email, amount: 100000 },
    ].sort((x, y) => x.email.localeCompare(y.email)),
  );
  expect(participantEmails(ids.dinner)).toEqual([A.email, B.email, D.email].sort());
  const log = dbQuery(`SELECT action FROM trip_activities WHERE expense_id = '${sqlId(ids.dinner)}' ORDER BY created_at`);
  expect(log.map((r) => r.action)).toEqual(['expense_created', 'expense_updated']);
});

test('Scenario 5: delete (confirmation, hidden, excluded, history kept)', async ({ page, request }) => {
  const res = await request.post(`/api/v1/trips/${tripId}/expenses`, {
    headers: headers[A.email],
    data: {
      title: 'Wrong taxi entry',
      amount_minor: 75_000,
      category_id: 'transportation',
      expense_date: iso(0),
      payers: [{ user_id: ids[A.email], amount_minor: 75_000 }],
      participants: [{ user_id: ids[A.email] }],
    },
  });
  expect(res.status()).toBe(201);
  const id = (await res.json()).id;
  const totalBefore = (await (await request.get(`/api/v1/trips/${tripId}/expenses/summary`, { headers: headers[A.email] })).json()).total_amount_minor;

  await login(page, A.email);
  await page.goto(`/trips/${tripId}/expenses/${id}`);
  await page.getByRole('button', { name: 'Delete' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete this expense?' });
  await expect(dialog).toContainText('Are you sure you want to delete this expense?');
  await expect(dialog).toContainText('Wrong taxi entry');
  await expect(dialog).toContainText('₹750.00');
  await expect(dialog).toContainText('Transportation');
  await expect(dialog).toContainText('no longer be included');
  await dialog.getByRole('button', { name: 'Delete expense' }).click();
  await expect(page.getByText('Expense deleted')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/trips/${tripId}/expenses$`));
  await expect(page.getByRole('link', { name: /Wrong taxi entry/ })).toHaveCount(0);

  const summary = await (await request.get(`/api/v1/trips/${tripId}/expenses/summary`, { headers: headers[A.email] })).json();
  expect(summary.total_amount_minor).toBe(totalBefore - 75_000);
  expect(expenseRow(id).status).toBe('deleted');
  expect(dbQuery(`SELECT action FROM trip_activities WHERE expense_id = '${sqlId(id)}' ORDER BY created_at`).map((r) => r.action)).toEqual([
    'expense_created',
    'expense_deleted',
  ]);
  // Admins can still review the deleted record.
  await page.getByRole('button', { name: 'Deleted', exact: true }).click();
  await expect(page.getByRole('link', { name: /Wrong taxi entry/ })).toContainText('Deleted');
});

test('Scenario 6: permissions are enforced by the server', async ({ page, request }) => {
  const memberExpense = await request.post(`/api/v1/trips/${tripId}/expenses`, {
    headers: headers[B.email],
    data: {
      title: 'Snacks for the drive',
      amount_minor: 34_000,
      category_id: 'groceries',
      expense_date: iso(0),
      payers: [{ user_id: ids[B.email], amount_minor: 34_000 }],
      participants: [{ user_id: ids[B.email] }, { user_id: ids[C.email] }],
    },
  });
  expect(memberExpense.status()).toBe(201);
  const memberExpenseId = (await memberExpense.json()).id;

  // Viewer: sees expenses, has no write controls, and the API refuses writes.
  await login(page, D.email);
  await page.goto(`/trips/${tripId}/expenses`);
  await expect(page.getByRole('link', { name: /Dinner at Thalassa/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Add expense' })).toHaveCount(0);
  await page.getByRole('link', { name: /Dinner at Thalassa/ }).click();
  await expect(page.getByRole('heading', { name: 'Dinner at Thalassa' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Edit expense' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  const viewerCreate = await request.post(`/api/v1/trips/${tripId}/expenses`, {
    headers: headers[D.email],
    data: {
      title: 'Sneaky',
      amount_minor: 100,
      category_id: 'other',
      expense_date: iso(0),
      payers: [{ user_id: ids[D.email], amount_minor: 100 }],
      participants: [{ user_id: ids[D.email] }],
    },
  });
  expect(viewerCreate.status()).toBe(403);

  // Member: can't edit the admin's expense.
  const memberEdit = await request.patch(`/api/v1/trips/${tripId}/expenses/${ids.dinner}`, {
    headers: headers[B.email],
    data: { version: 2, title: 'Hijacked' },
  });
  expect(memberEdit.status()).toBe(403);

  // Admin: edits the member's expense through the UI.
  await page.context().clearCookies();
  await login(page, A.email);
  await page.goto(`/trips/${tripId}/expenses/${memberExpenseId}/edit`);
  await page.getByLabel('Title').fill('Snacks & chai for the drive');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Expense updated')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Snacks & chai for the drive' })).toBeVisible();
  expect(expenseRow(memberExpenseId).title).toBe('Snacks & chai for the drive');
  expect(expenseRow(ids.dinner).title).toBe('Dinner at Thalassa');
});

test('Scenario 7: financial accuracy (no rounding, invalid input rejected)', async ({ page, request }) => {
  await login(page, A.email);

  // Invalid inputs are explained and never submitted.
  await startExpense(page, { title: 'Bad amount', amount: '100.255' });
  await page.getByRole('button', { name: 'Save expense' }).click();
  await expect(page.getByText('Use at most 2 decimal places').first()).toBeVisible();
  await page.getByLabel('Amount (INR)').fill('-5');
  await expect(page.getByText("Amount can't be negative").first()).toBeVisible();
  await page.getByLabel('Amount (INR)').fill('0');
  await expect(page.getByText('Amount must be greater than zero').first()).toBeVisible();
  await expect(page).toHaveURL(/\/expenses\/new$/);

  // ₹100.25 paid by two people (₹0.25 + ₹100.00).
  await startExpense(page, { title: 'Chai and biscuits', amount: '100.25', category: 'Food & Dining' });
  await personBox(payersRegion(page), C).check();
  await page.getByLabel('Amount paid by Asha Admin').fill('0.25');
  await page.getByLabel('Amount paid by Chirag Member').fill('100');
  await expect(payersRegion(page)).toContainText('₹100.25 of ₹100.25 allocated.');
  const chai = await saveNew(page);
  expect(expenseRow(chai).amount_minor).toBe(10025);
  expect(payerRows(chai).map((p) => p.amount).sort((x, y) => x - y)).toEqual([25, 10000]);

  // ₹0.01 through the form.
  await startExpense(page, { title: 'One paisa test', amount: '0.01', category: 'Other' });
  const paisa = await saveNew(page);
  await expect(page.getByText('₹0.01').first()).toBeVisible();
  expect(expenseRow(paisa).amount_minor).toBe(1);

  // ₹1,000.50 and ₹99,999.99 through the API, then displayed exactly.
  for (const [title, minor] of [['Thousand fifty', 100_050], ['Big booking', 9_999_999]]) {
    const res = await request.post(`/api/v1/trips/${tripId}/expenses`, {
      headers: headers[A.email],
      data: {
        title,
        amount_minor: minor,
        category_id: 'other',
        expense_date: iso(0),
        payers: [{ user_id: ids[A.email], amount_minor: minor }],
        participants: [{ user_id: ids[A.email] }],
      },
    });
    expect(res.status()).toBe(201);
    expect(expenseRow((await res.json()).id).amount_minor).toBe(minor);
  }
  for (const bad of [100.5, -100, 0, '100']) {
    const res = await request.post(`/api/v1/trips/${tripId}/expenses`, {
      headers: headers[A.email],
      data: {
        title: 'Invalid',
        amount_minor: bad,
        category_id: 'other',
        expense_date: iso(0),
        payers: [{ user_id: ids[A.email], amount_minor: bad }],
        participants: [{ user_id: ids[A.email] }],
      },
    });
    expect(res.status(), `amount ${bad}`).toBe(422);
  }
  await page.goto(`/trips/${tripId}/expenses?sort=amount_desc`);
  await expect(page.getByRole('link', { name: /Big booking/ })).toContainText('₹99,999.99');
  await expect(page.getByRole('link', { name: /Thousand fifty/ })).toContainText('₹1,000.50');
  // Search + filter + reset on real data.
  await page.getByRole('searchbox', { name: 'Search expenses' }).fill('booking');
  await expect(page.getByRole('link', { name: /Big booking/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Thousand fifty/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await expect(page.getByRole('link', { name: /Thousand fifty/ })).toBeVisible();
  const total = dbQuery(`SELECT SUM(amount_minor) AS total FROM expenses WHERE status = 'active' AND trip_id = '${sqlId(tripId)}'`)[0].total;
  const summary = await (await request.get(`/api/v1/trips/${tripId}/expenses/summary`, { headers: headers[A.email] })).json();
  expect(summary.total_amount_minor).toBe(Number(total));
});

test('Scenario 8: responsive expense workflow', async ({ page }) => {
  test.setTimeout(240_000); // 8 viewports x 3 pages; slower against a remote PostgreSQL
  await login(page, A.email);
  for (const width of [320, 375, 430, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 768 ? 820 : 900 });
    await page.goto(`/trips/${tripId}/expenses`);
    await expect(page.getByRole('link', { name: /Dinner at Thalassa/ })).toBeVisible();
    await assertNoHorizontalScroll(page, `expenses list @${width}`);
    await page.getByRole('button', { name: 'Filters' }).click();
    await expect(page.getByLabel('Paid by')).toBeVisible();
    await assertNoHorizontalScroll(page, `filters @${width}`);
    await page.goto(`/trips/${tripId}/expenses/${ids.dinner}`);
    await expect(page.getByRole('heading', { name: 'Dinner at Thalassa' })).toBeVisible();
    await assertNoHorizontalScroll(page, `expense details @${width}`);
    await page.goto(`/trips/${tripId}/expenses/new`);
    await expect(page.getByRole('heading', { name: 'Add an expense' })).toBeVisible();
    await personBox(payersRegion(page), B).check();
    await assertNoHorizontalScroll(page, `add expense form @${width}`);
    if ([320, 768, 1440].includes(width)) await page.screenshot({ path: join(shotsDir, `p4-form-${width}.png`), fullPage: true });
  }

  // The whole add flow on a small phone.
  await page.setViewportSize({ width: 375, height: 812 });
  await startExpense(page, { title: 'Mobile fuel stop', amount: '1250.75', category: 'Fuel' });
  await page.getByRole('radio', { name: 'Custom amounts' }).check({ force: true });
  await participantsRegion(page).getByRole('button', { name: 'Clear' }).click();
  await personBox(participantsRegion(page), A).check();
  await personBox(participantsRegion(page), B).check();
  await page.getByLabel('Custom amounts for Asha Admin').fill('1000.75');
  await page.getByLabel('Custom amounts for Bina Member').fill('250');
  await expect(page.getByRole('region', { name: 'Split', exact: true })).toContainText('₹1,250.75 of ₹1,250.75 allocated.');
  await assertNoHorizontalScroll(page, 'mobile form filled');
  const id = await saveNew(page);
  await expect(page.getByRole('region', { name: 'Split between' })).toContainText('₹1,000.75');
  await page.screenshot({ path: join(shotsDir, 'p4-details-375.png'), fullPage: true });
  expect(expenseRow(id)).toMatchObject({ amount_minor: 125075, split_type: 'exact' });
  const splits = dbQuery(`SELECT split_value FROM expense_participants WHERE expense_id = '${sqlId(id)}' ORDER BY split_value`);
  expect(splits.map((r) => r.split_value)).toEqual([25000, 100075]);
  await page.goto(`/trips/${tripId}/expenses`);
  await expect(page.getByRole('link', { name: /Mobile fuel stop/ })).toBeVisible();
  await page.screenshot({ path: join(shotsDir, 'p4-list-375.png'), fullPage: true });
});
