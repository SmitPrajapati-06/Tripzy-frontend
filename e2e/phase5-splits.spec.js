import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { dbQuery, e2eDatabase } from './db.mjs';
import { waitForLink } from './mailbox.js';

// Phase 5: the splitting engine, end to end. Every scenario checks the rows
// the backend wrote (expense_splits / expense_split_calculations) as well as
// what the UI shows. Runs on the isolated E2E database (SQLite, or a
// throwaway PostgreSQL schema with E2E_PG_URL / E2E_PG_SCHEMA).
const PASSWORD = 'Sup3r$ecret!';
const stamp = Date.now();
const user = (key, name) => ({ name, email: `${key}.p5.${stamp}@example.com` });
const A = user('asha', 'Asha Admin');
const B = user('bina', 'Bina Member');
const C = user('chirag', 'Chirag Member');
const D = user('dia', 'Dia Member');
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

const headers = {};
const ids = {};
let tripId;

const payersRegion = (page) => page.getByRole('region', { name: 'Paid by' });
const participantsRegion = (page) => page.getByRole('region', { name: 'Participants' });
const splitRegion = (page) => page.getByRole('region', { name: 'Split', exact: true });
const breakdown = (page) => page.getByRole('region', { name: 'Split breakdown' });
const personBox = (region, person) => region.getByRole('checkbox', { name: new RegExp(person.name) });
const tableRow = (page, person) => breakdown(page).getByTestId(`split-row-${ids[person.email]}`);

async function startExpense(page, { title, amount, participants }) {
  await page.goto(`/trips/${tripId}/expenses/new`);
  await expect(page.getByRole('heading', { name: 'Add an expense' })).toBeVisible();
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Amount (INR)').fill(amount);
  await page.getByRole('radio', { name: 'Food & Dining' }).check({ force: true });
  if (participants) {
    await participantsRegion(page).getByRole('button', { name: 'Clear' }).click();
    for (const p of participants) await personBox(participantsRegion(page), p).check();
  }
}

async function saveNew(page) {
  await page.getByRole('button', { name: 'Save expense' }).click();
  await expect(page).toHaveURL(new RegExp(`/trips/${tripId}/expenses/[0-9a-f-]{36}$`));
  return page.url().split('/').pop();
}

/** The authoritative rows the backend saved, keyed by email. */
function splitRows(expenseId) {
  const rows = dbQuery(
    `SELECT u.email AS email, s.paid_amount_minor AS paid, s.share_amount_minor AS share, s.net_amount_minor AS net
     FROM expense_splits s JOIN users u ON u.id = s.user_id WHERE s.expense_id = '${sqlId(expenseId)}' ORDER BY u.email`,
  );
  return Object.fromEntries(rows.map((r) => [r.email, { paid: Number(r.paid), share: Number(r.share), net: Number(r.net) }]));
}
const calculations = (expenseId) =>
  dbQuery(
    `SELECT revision, reason, split_type, amount_minor FROM expense_split_calculations WHERE expense_id = '${sqlId(expenseId)}' ORDER BY revision`,
  ).map((r) => ({ ...r, revision: Number(r.revision), amount_minor: Number(r.amount_minor) }));
const totals = (rows) => ({
  share: Object.values(rows).reduce((s, r) => s + r.share, 0),
  net: Object.values(rows).reduce((s, r) => s + r.net, 0),
});

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request }) => {
  for (const u of [A, B, C, D, E]) await createVerifiedUser(request, u);
  for (const u of [A, B, C, D, E]) headers[u.email] = await apiToken(request, u.email);
  const res = await request.post('/api/v1/trips', {
    headers: headers[A.email],
    data: { name: 'Split Test Trip', destination: 'Manali, India', cover_id: 'cover-mountains', start_date: iso(-1), end_date: iso(4) },
  });
  expect(res.status()).toBe(201);
  tripId = (await res.json()).id;
  for (const u of [B, C, D, E]) {
    const inv = await request.post(`/api/v1/trips/${tripId}/invitations`, { headers: headers[A.email], data: { emails: [u.email], role: 'member' } });
    expect(inv.status()).toBe(200);
    const link = await waitForLink({ to: u.email, subject: 'invited you', path: '/invite' });
    const token = new URL(link).searchParams.get('token');
    expect((await request.post('/api/v1/invitations/accept', { headers: headers[u.email], data: { token } })).status()).toBe(200);
  }
  for (const u of [A, B, C, D, E]) {
    ids[u.email] = (await (await request.get('/api/v1/users/me', { headers: headers[u.email] })).json()).id;
  }
});

test('Scenario 1: ₹1,000 split equally among 3 of 5 members', async ({ page }) => {
  await login(page, A.email);
  await startExpense(page, { title: 'Cafe lunch', amount: '1000', participants: [A, B, C] });
  await expect(participantsRegion(page).getByText('3 of 5 selected')).toBeVisible();
  // Live estimate in the form (the server calculates the real split on save).
  const estimate = splitRegion(page).getByRole('list', { name: 'Estimated shares' });
  await expect(estimate).toContainText('₹333.34*');
  await expect(splitRegion(page)).toContainText('1 extra ₹0.01 goes to');
  const id = await saveNew(page);
  ids.lunch = id;

  // Backend allocation, straight from the database.
  const rows = splitRows(id);
  expect(Object.keys(rows).sort()).toEqual([A.email, B.email, C.email].sort());
  expect(Object.values(rows).map((r) => r.share).sort()).toEqual([33333, 33333, 33334]);
  expect(totals(rows)).toEqual({ share: 100000, net: 0 });
  expect(rows[A.email]).toEqual({ paid: 100000, share: rows[A.email].share, net: 100000 - rows[A.email].share });
  for (const excluded of [D.email, E.email]) expect(rows[excluded]).toBeUndefined();
  // The documented tie-break: the extra paisa goes to the participant whose id sorts first.
  const first = [A, B, C].sort((x, y) => (ids[x.email] < ids[y.email] ? -1 : 1))[0];
  expect(rows[first.email].share).toBe(33334);
  expect(calculations(id)).toEqual([{ revision: 1, reason: 'created', split_type: 'equal', amount_minor: 100000 }]);

  // Frontend breakdown shows the server's numbers.
  await expect(breakdown(page)).toContainText('revision 1');
  await expect(tableRow(page, first)).toContainText('₹333.34*');
  for (const p of [A, B, C].filter((x) => x !== first)) await expect(tableRow(page, p)).toContainText('₹333.33');
  await expect(breakdown(page)).toContainText('₹0.01 was given to the marked person');
  await expect(breakdown(page).getByRole('table').locator('tfoot')).toContainText('₹1,000.00');
});

test('Scenario 2: two payers, equal split, per-expense nets', async ({ page }) => {
  await login(page, A.email);
  await startExpense(page, { title: 'Cottage booking', amount: '3000', participants: [A, B, C] });
  await personBox(payersRegion(page), B).check();
  await page.getByLabel('Amount paid by Asha Admin').fill('2000');
  await page.getByLabel('Amount paid by Bina Member').fill('1000');
  const id = await saveNew(page);
  ids.cottage = id;

  const rows = splitRows(id);
  expect(rows).toEqual({
    [A.email]: { paid: 200000, share: 100000, net: 100000 },
    [B.email]: { paid: 100000, share: 100000, net: 0 },
    [C.email]: { paid: 0, share: 100000, net: -100000 },
  });
  expect(totals(rows)).toEqual({ share: 300000, net: 0 });

  await expect(tableRow(page, A)).toContainText(/₹2,000\.00.*₹1,000\.00.*\+₹1,000\.00.*Receives/);
  await expect(tableRow(page, B)).toContainText(/₹1,000\.00.*₹1,000\.00.*₹0\.00.*Settled/);
  await expect(tableRow(page, C)).toContainText(/₹0\.00.*₹1,000\.00.*-₹1,000\.00.*Owes/);
  await expect(breakdown(page)).toContainText('Net for this expense only');
  await page.screenshot({ path: join(shotsDir, 'p5-breakdown-1440.png'), fullPage: true });

  // Phone layout: stacked cards, no horizontal scroll.
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(breakdown(page).getByRole('list', { name: 'Split per person' })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `breakdown overflows at ${width}px`).toBeLessThanOrEqual(0);
    await breakdown(page).screenshot({ path: join(shotsDir, `p5-breakdown-${width}.png`) });
  }
});

test('Scenario 3: custom amounts must add up before saving', async ({ page }) => {
  await login(page, A.email);
  await startExpense(page, { title: 'Ski rental', amount: '2000', participants: [A, B, C] });
  await page.getByRole('radio', { name: 'Custom amounts' }).check({ force: true });
  await page.getByLabel('Custom amounts for Asha Admin').fill('500');
  await page.getByLabel('Custom amounts for Bina Member').fill('700');
  await page.getByLabel('Custom amounts for Chirag Member').fill('600');
  await expect(splitRegion(page)).toContainText('₹200.00 remaining to allocate.');
  await page.getByRole('button', { name: 'Save expense' }).click();
  await expect(page.getByText('₹200.00 remaining to allocate', { exact: true }).first()).toBeVisible();
  await expect(page).toHaveURL(/\/expenses\/new$/);

  await page.getByLabel('Custom amounts for Chirag Member').fill('800');
  await expect(splitRegion(page)).toContainText('₹2,000.00 of ₹2,000.00 allocated.');
  const id = await saveNew(page);
  const rows = splitRows(id);
  expect([rows[A.email].share, rows[B.email].share, rows[C.email].share]).toEqual([50000, 70000, 80000]);
  expect(totals(rows)).toEqual({ share: 200000, net: 0 });
  await expect(tableRow(page, C)).toContainText('₹800.00');
});

test('Scenario 4: percentages must total 100%', async ({ page, request }) => {
  await login(page, A.email);
  await startExpense(page, { title: 'Paragliding', amount: '1000', participants: [A, B, C] });
  await page.getByRole('radio', { name: 'Percentages' }).check({ force: true });
  await page.getByLabel('Percentages for Asha Admin').fill('50');
  await page.getByLabel('Percentages for Bina Member').fill('30');
  await page.getByLabel('Percentages for Chirag Member').fill('10');
  await expect(splitRegion(page)).toContainText('90% of 100% assigned. Your percentages must total 100%.');
  await page.getByRole('button', { name: 'Save expense' }).click();
  await expect(page.getByText('Your percentages must total 100% (currently 90%)').first()).toBeVisible();
  await expect(page).toHaveURL(/\/expenses\/new$/);

  // The server rejects the same configuration on its own, too.
  const rejected = await request.post(`/api/v1/trips/${tripId}/expenses`, {
    headers: headers[A.email],
    data: {
      title: 'Bypass attempt', amount_minor: 100000, category_id: 'activities', expense_date: iso(0), split_type: 'percentage',
      payers: [{ user_id: ids[A.email], amount_minor: 100000 }],
      participants: [
        { user_id: ids[A.email], split_value: 5000 },
        { user_id: ids[B.email], split_value: 3000 },
        { user_id: ids[C.email], split_value: 1000 },
      ],
    },
  });
  expect(rejected.status()).toBe(422);
  expect((await rejected.json()).error.message).toContain('Your percentages must total 100%');

  await page.getByLabel('Percentages for Chirag Member').fill('20');
  await expect(splitRegion(page)).toContainText('100% of 100% assigned.');
  const id = await saveNew(page);
  const rows = splitRows(id);
  expect([rows[A.email].share, rows[B.email].share, rows[C.email].share]).toEqual([50000, 30000, 20000]);
  expect(totals(rows)).toEqual({ share: 100000, net: 0 });
  await expect(tableRow(page, A)).toContainText('50%');
});

test('Scenario 5: editing participants and the split method recalculates', async ({ page }) => {
  await login(page, A.email);
  await page.goto(`/trips/${tripId}/expenses/${ids.lunch}`);
  await page.getByRole('link', { name: 'Edit expense' }).click();
  await expect(page.getByRole('heading', { name: 'Edit expense' })).toBeVisible();
  await personBox(participantsRegion(page), C).uncheck();
  await personBox(participantsRegion(page), D).check();
  await page.getByRole('radio', { name: 'Shares' }).check({ force: true });
  await page.getByLabel('Shares for Asha Admin').fill('2');
  await page.getByLabel('Shares for Bina Member').fill('1');
  await page.getByLabel('Shares for Dia Member').fill('1');
  await expect(splitRegion(page).getByLabel('Estimated share for Asha Admin')).toContainText('₹500.00');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('dialog', { name: 'Update financial details?' }).getByRole('button', { name: 'Yes, update' }).click();
  await expect(page.getByText('Expense updated')).toBeVisible();

  const rows = splitRows(ids.lunch);
  expect(rows).toEqual({
    [A.email]: { paid: 100000, share: 50000, net: 50000 },
    [B.email]: { paid: 0, share: 25000, net: -25000 },
    [D.email]: { paid: 0, share: 25000, net: -25000 },
  });
  expect(rows[C.email]).toBeUndefined(); // the old allocation is no longer active
  expect(calculations(ids.lunch)).toEqual([
    { revision: 1, reason: 'created', split_type: 'equal', amount_minor: 100000 },
    { revision: 2, reason: 'updated', split_type: 'shares', amount_minor: 100000 },
  ]);

  await page.reload();
  await expect(breakdown(page)).toContainText('revision 2');
  await expect(tableRow(page, A)).toContainText('2 shares');
  await breakdown(page).getByRole('button', { name: 'Calculation history' }).click();
  const history = breakdown(page).getByRole('list', { name: 'Calculation history' });
  await expect(history).toContainText('Revision 2');
  await expect(history).toContainText('Revision 1');
  await expect(history.getByRole('listitem').filter({ hasText: 'Revision 1' })).toContainText('Chirag Member');
  await expect(page.getByRole('region', { name: 'History' })).toContainText('added Dia Member; removed Chirag Member');

  // A non-financial edit doesn't create a new revision.
  const before = calculations(ids.lunch).length;
  await page.getByRole('link', { name: 'Edit expense' }).click();
  await page.getByLabel('Title').fill('Cafe lunch (team)');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Expense updated')).toBeVisible();
  expect(calculations(ids.lunch)).toHaveLength(before);
});

test('Scenario 6: a deleted expense is excluded, its records kept', async ({ page, request }) => {
  await login(page, A.email);
  await startExpense(page, { title: 'Cancelled tour', amount: '1500', participants: [A, E] });
  const id = await saveNew(page);
  expect(totals(splitRows(id))).toEqual({ share: 150000, net: 0 });

  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog', { name: 'Delete this expense?' }).getByRole('button', { name: 'Delete expense' }).click();
  await expect(page).toHaveURL(new RegExp(`/trips/${tripId}/expenses$`));

  const active = dbQuery(
    `SELECT DISTINCT s.expense_id AS id FROM expense_splits s JOIN expenses e ON e.id = s.expense_id
     WHERE e.trip_id = '${sqlId(tripId)}' AND e.status = 'active'`,
  ).map((r) => String(r.id).replaceAll('-', ''));
  expect(active).not.toContain(id.replaceAll('-', ''));
  expect(active).toContain(ids.cottage.replaceAll('-', ''));
  // Nothing was destroyed: the split rows and the calculation history remain.
  expect(Object.keys(splitRows(id)).sort()).toEqual([A.email, E.email].sort());
  expect(calculations(id)).toHaveLength(1);

  // Members can't read it any more; the admin sees it marked as not counted.
  const asMember = await request.get(`/api/v1/trips/${tripId}/expenses/${id}/split`, { headers: headers[E.email] });
  expect(asMember.status()).toBe(404);
  await page.goto(`/trips/${tripId}/expenses/${id}`);
  await expect(breakdown(page)).toContainText('This expense was deleted, so its split no longer counts anywhere');
  const recalc = await request.post(`/api/v1/trips/${tripId}/expenses/${id}/recalculate`, { headers: headers[A.email] });
  expect(recalc.status()).toBe(404);
});
