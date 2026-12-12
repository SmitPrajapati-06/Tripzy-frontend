import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { dbQuery, e2eDatabase, python } from './db.mjs';
import { waitForLink } from './mailbox.js';

// Phase 9: reports and exports, on the isolated E2E database. What's on screen and
// in the downloaded files is compared with the rows in it.
const PASSWORD = 'Sup3r$ecret!';
const stamp = Date.now();
const user = (key, name) => ({ name, email: `${key}.p9.${stamp}@example.com` });
const A = user('asha', 'Asha Admin');
const B = user('bina', 'Bina Member');
const C = user('chirag', 'Chirag Member');
const D = user('dev', 'Dev Viewer');
const X = user('xavi', 'Xavi Outsider');
const PEOPLE = [A, B, C, D, X];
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
const rupees = (minor) =>
  `${minor < 0 ? '-' : ''}₹${Math.floor(Math.abs(minor) / 100).toLocaleString('en-IN')}.${String(Math.abs(minor) % 100).padStart(2, '0')}`;
const plain = (minor) => `${minor < 0 ? '-' : ''}${Math.floor(Math.abs(minor) / 100)}.${String(Math.abs(minor) % 100).padStart(2, '0')}`;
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
async function session(browser, who) {
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  await login(page, who);
  return { page, context };
}
const openReports = async (page, search = '') => {
  await page.goto(`/trips/${tripId}/reports${search}`);
  await expect(page.getByRole('heading', { level: 2, name: 'Reports & Analytics' })).toBeVisible();
  await expect(card(page, 'Total Expenses')).toBeVisible();
};
const summary = (page) => page.getByRole('region', { name: 'Summary' });
const card = (page, label) => summary(page).locator('dl').first().locator('> div').filter({ hasText: label });
const tableRow = (page, table, name) => page.getByRole('table', { name: table }).getByRole('row').filter({ hasText: name });
const send = async (request, who, path, data, method = 'post') => {
  const res = await request[method](`/api/v1${path}`, { headers: headers[who.email], data });
  expect([200, 201, 204], `${path}: ${await res.text()}`).toContain(res.status());
  return res.status() === 204 ? null : res.json();
};
const get = async (request, who, path) => {
  const res = await request.get(`/api/v1${path}`, { headers: headers[who.email] });
  expect(res.status(), path).toBe(200);
  return res.json();
};
const addExpense = (request, who, title, category_id, amount_minor, expense_date, payers, participants, split_type = 'equal') =>
  send(request, who, `/trips/${tripId}/expenses`, {
    title, category_id, amount_minor, expense_date, split_type,
    payers: payers.map(([u, amount]) => ({ user_id: ids[u.email], amount_minor: amount })),
    participants: participants.map(([u, split_value]) => ({ user_id: ids[u.email], ...(split_value === undefined ? {} : { split_value }) })),
  });

const norm = (id) => String(id).replaceAll('-', '');
/** Per person, straight from the database: paid and share (Phase 5), and the balance after confirmed payments. */
function dbMembers() {
  const t = sqlId(tripId);
  const splits = dbQuery(
    `SELECT s.user_id AS uid, SUM(s.paid_amount_minor) AS paid, SUM(s.share_amount_minor) AS share, SUM(s.net_amount_minor) AS net
     FROM expense_splits s JOIN expenses e ON e.id = s.expense_id WHERE e.trip_id = '${t}' AND e.status = 'active' GROUP BY s.user_id`,
  );
  const settled = dbQuery(`SELECT payer_id, receiver_id, amount_minor FROM settlements WHERE trip_id = '${t}' AND status = 'confirmed'`);
  return Object.fromEntries(
    [A, B, C].map((p) => {
      const mine = norm(ids[p.email]);
      const s = splits.find((r) => norm(r.uid) === mine);
      const sum = (key) => settled.filter((r) => norm(r[key]) === mine).reduce((n, r) => n + Number(r.amount_minor), 0);
      return [p.name, { paid: Number(s.paid), share: Number(s.share), balance: Number(s.net) + sum('payer_id') - sum('receiver_id') }];
    }),
  );
}
const balanceWords = (minor) => (minor === 0 ? 'Settled' : `${minor > 0 ? 'Gets back' : 'Owes'} ${rupees(Math.abs(minor))}`);

/** Reads a CSV file the way a spreadsheet would. */
function parseCsv(text) {
  const rows = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') cell += text[(i += 1)];
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',' || ch === '\n') {
      rows.at(-1).push(cell.replace(/\r$/, ''));
      cell = '';
      if (ch === '\n') rows.push([]);
    } else cell += ch;
  }
  const [head, ...body] = rows.filter((r) => r.length);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
async function saved(page, click, name) {
  const [download] = await Promise.all([page.waitForEvent('download'), click()]);
  expect(await download.failure()).toBeNull();
  expect(download.suggestedFilename()).toMatch(name);
  const path = join(shotsDir, '..', download.suggestedFilename());
  await download.saveAs(path);
  return path;
}
async function csv(page, label) {
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export CSV' });
  const path = await saved(page, () => dialog.getByRole('button', { name: label }).click(), /^Tripzy_\w+_Phase_Nine_Trip_\d{4}-\d\d-\d\d\.csv$/);
  await expect(dialog).toBeHidden();
  const bytes = readFileSync(path);
  expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // so Excel reads UTF-8
  return parseCsv(bytes.subarray(3).toString('utf8'));
}
/** The PDF's real text, read by another library than the one that wrote it. */
function pdfText(path) {
  expect(readFileSync(path).subarray(0, 5).toString()).toBe('%PDF-');
  const code = 'import sys,pypdf; r=pypdf.PdfReader(sys.argv[1]); sys.stdout.buffer.write("\\n".join(p.extract_text() for p in r.pages).encode())';
  return execFileSync(python, ['-c', code, path]).toString('utf8').replace(/\s+/g, ' ');
}

const TOTAL = 1_137_396;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request }) => {
  test.setTimeout(180_000);
  for (const u of PEOPLE) {
    const res = await request.post('/api/v1/auth/register', { data: { full_name: u.name, email: u.email, password: PASSWORD, confirm_password: PASSWORD } });
    expect(res.status()).toBe(201);
    const token = new URL(await waitForLink({ to: u.email, subject: 'verify', path: '/verify-email' })).searchParams.get('token');
    expect((await request.post('/api/v1/auth/verify-email', { data: { token } })).status()).toBe(200);
    const signIn = await request.post('/api/v1/auth/login', { data: { email: u.email, password: PASSWORD, remember_me: false } });
    headers[u.email] = { Authorization: `Bearer ${(await signIn.json()).access_token}` };
    ids[u.email] = (await get(request, u, '/users/me')).id;
  }
  // 1-2. A trip with four members.
  const trip = await send(request, A, '/trips', {
    name: 'Phase Nine Trip', destination: 'Goa, India', cover_id: 'cover-beach', start_date: iso(-45), end_date: iso(5), estimated_budget: '10000.00',
  });
  tripId = trip.id;
  for (const [u, role] of [[B, 'member'], [C, 'member'], [D, 'viewer']]) {
    await send(request, A, `/trips/${tripId}/invitations`, { emails: [u.email], role });
    const token = new URL(await waitForLink({ to: u.email, subject: 'invited you', path: '/invite' })).searchParams.get('token');
    await send(request, u, '/invitations/accept', { token });
  }
});

test('an empty trip says so, on screen and in its exports', async ({ browser }) => {
  const { page, context } = await session(browser, B);
  await page.goto(`/trips/${tripId}`);
  await page.getByRole('navigation', { name: 'Trip sections' }).getByRole('link', { name: 'Reports' }).click();
  await expect(page.getByText('No expenses yet')).toBeVisible();
  await expect(card(page, 'Total Expenses')).toContainText('₹0.00');
  await expect(card(page, 'Budget Remaining')).toContainText('₹10,000.00');
  expect(await csv(page, /^Expenses/)).toEqual([]);
  await page.getByRole('link', { name: 'Add an expense' }).click();
  await expect(page).toHaveURL(/\/expenses\/new$/);
  await context.close();
});

test('real expenses, splits and payments: every number on the page matches the database', async ({ browser, request }) => {
  test.setTimeout(150_000);
  await test.step('3-5. expenses in several categories, with different payers and every split type', async () => {
    await addExpense(request, A, 'Beach hotel', 'accommodation', 900_000, iso(-2), [[A, 600_000], [B, 300_000]], [[A], [B], [C]]);
    await addExpense(request, B, 'Dinner', 'food_dining', 100_001, iso(0), [[B, 100_001]], [[A], [B], [C]]);
    await addExpense(request, A, 'Taxi', 'transportation', 80_000, iso(-1), [[A, 80_000]], [[A, 2500], [B, 7500]], 'percentage');
    await addExpense(request, B, 'Kayaks', 'activities', 45_050, iso(-10), [[B, 45_050]], [[A, 2], [B, 1], [C, 1]], 'shares');
    await addExpense(request, A, '=1+1 souvenirs', 'shopping', 12_345, iso(-40), [[A, 12_345]], [[A, 2_345], [B, 10_000]], 'exact');
    const gone = await addExpense(request, A, 'Mistake', 'fuel', 777_777, iso(0), [[A, 777_777]], [[A], [B]]);
    const res = await request.delete(`/api/v1/trips/${tripId}/expenses/${gone.id}`, { headers: headers[A.email] });
    expect(res.ok()).toBe(true);
  });
  await test.step('6. the split engine allocated all of it', async () => {
    const rows = dbQuery(
      `SELECT e.amount_minor AS amount, SUM(s.paid_amount_minor) AS paid, SUM(s.share_amount_minor) AS share FROM expenses e
       JOIN expense_splits s ON s.expense_id = e.id WHERE e.trip_id = '${sqlId(tripId)}' AND e.status = 'active' GROUP BY e.id, e.amount_minor`,
    );
    expect(rows).toHaveLength(5);
    rows.forEach((r) => expect([Number(r.paid), Number(r.share)]).toEqual([Number(r.amount), Number(r.amount)]));
    expect(rows.reduce((n, r) => n + Number(r.amount), 0)).toBe(TOTAL);
  });
  await test.step('7. one confirmed payment, and one nobody confirmed', async () => {
    const [plan] = (await get(request, A, `/trips/${tripId}/settlement-recommendations`)).items;
    const who = (id) => PEOPLE.find((p) => ids[p.email] === id);
    const pay = (amount_minor) =>
      send(request, who(plan.payer.id), `/trips/${tripId}/settlements`, { payer_id: plan.payer.id, receiver_id: plan.receiver.id, amount_minor, payment_method: 'upi' });
    const s = await pay(50_000);
    await send(request, who(plan.receiver.id), `/trips/${tripId}/settlements/${s.id}/confirm`);
    await pay(12_300);
  });

  const { page, context } = await session(browser, B);
  await openReports(page); // 8
  await test.step('9. totals', async () => {
    await expect(card(page, 'Total Expenses')).toContainText('₹11,373.96');
    await expect(card(page, 'Total Expenses')).toContainText('5 expenses');
    await expect(card(page, 'Average Expense')).toContainText('₹2,274.79');
    await expect(card(page, 'Total Members Paid')).toContainText('₹11,373.96');
    await expect(summary(page)).toContainText(/Largest expense\s*₹9,000\.00/);
    await expect(summary(page)).toContainText(/Smallest expense\s*₹123\.45/);
    await expect(page.getByText('Showing All time')).toBeVisible();
  });
  await test.step('10. categories', async () => {
    const expected = [['Accommodation', '79.13%', '₹9,000.00'], ['Food & Dining', '8.79%', '₹1,000.01'], ['Transportation', '7.03%', '₹800.00'], ['Activities & Adventure', '3.96%', '₹450.50'], ['Shopping', '1.09%', '₹123.45']];
    const rows = page.getByRole('table', { name: 'Spending by category' }).getByRole('row');
    await expect(rows).toHaveCount(expected.length + 1);
    for (const [i, cells] of expected.entries()) for (const cell of cells) await expect(rows.nth(i + 1)).toContainText(cell);
    const donut = page.getByRole('group', { name: 'Spending by category, donut chart' });
    await expect(donut.locator('.recharts-pie-sector')).toHaveCount(5);
    await donut.scrollIntoViewIfNeeded();
    const ring = await donut.boundingBox();
    await page.mouse.move(ring.x + ring.width / 2 + ring.height * 0.4, ring.y + ring.height / 2);
    await expect(donut).toContainText('₹9,000.00');
  });
  await test.step('11. members, against the Phase 5 and 6 rows', async () => {
    const expected = dbMembers();
    expect(Object.values(expected).reduce((n, m) => n + m.balance, 0)).toBe(0);
    for (const [name, m] of Object.entries(expected)) {
      const row = tableRow(page, 'Member spending', name);
      await expect(row).toContainText(rupees(m.paid));
      await expect(row).toContainText(rupees(m.share));
      await expect(row).toContainText(balanceWords(m.balance));
    }
    await expect(tableRow(page, 'Member spending', D.name)).toContainText('Settled');
    await page.getByRole('button', { name: `View ${B.name}’s report` }).click();
    const dialog = page.getByRole('dialog', { name: `${B.name}’s report` });
    await expect(dialog).toContainText(rupees(expected[B.name].share));
    await expect(dialog).toContainText('Expenses (5)');
    await expect(dialog).toContainText('Confirmed payments');
    await page.screenshot({ path: join(shotsDir, 'p9-member.png') });
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    const onSettlements = (await get(request, A, `/trips/${tripId}/balances`)).members;
    const onReports = (await get(request, A, `/trips/${tripId}/reports/members`)).members;
    for (const m of onSettlements) expect(onReports.find((r) => r.user.id === m.user.id).outstanding_minor).toBe(m.adjusted_minor);
  });
  await test.step('12. trends, by the date of the expense', async () => {
    const section = page.getByRole('region', { name: 'Spending over time' });
    await section.getByRole('button', { name: 'Day', exact: true }).click();
    await section.getByText('Show as a table').click();
    const rows = section.getByRole('table').getByRole('row');
    await expect(rows).toHaveCount(6);
    await expect(rows.last()).toContainText('₹1,000.01');
    await section.locator('.recharts-bar-rectangle path').last().hover();
    await expect(section).toContainText('Average');
    await section.getByRole('button', { name: 'Month', exact: true }).click();
    await expect(section.getByRole('button', { name: 'Month', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(section).toContainText('Average per month');
  });
  await test.step('13. budget', async () => {
    const section = page.getByRole('region', { name: 'Budget and actual spending' });
    await expect(section).toContainText('Over budget by ₹1,373.96');
    await expect(section).toContainText('113.73%');
    await expect(card(page, 'Budget Remaining')).toContainText('-₹1,373.96');
    expect((await get(request, A, `/trips/${tripId}`)).estimated_budget).toBe('10000.00'); // untouched
  });
  await test.step('largest expenses: sorting, pages and links', async () => {
    const section = page.getByRole('region', { name: 'Largest expenses' });
    const first = section.getByRole('list', { name: 'Expenses' }).getByRole('listitem').first();
    await expect(first).toContainText('Beach hotel');
    for (const [label, title] of [['Lowest first', '=1+1 souvenirs'], ['Newest first', 'Dinner'], ['Oldest first', '=1+1 souvenirs'], ['Highest first', 'Beach hotel']]) {
      await section.getByLabel('Sort expenses').selectOption({ label });
      await expect(first).toContainText(title);
    }
    await page.screenshot({ path: join(shotsDir, 'p9-reports-1440.png'), fullPage: true });
    await first.getByRole('link').click();
    await expect(page.getByRole('heading', { name: 'Beach hotel' })).toBeVisible();
  });
  await context.close();
});

test('14. dates and other filters narrow every number, and survive a refresh', async ({ browser }) => {
  test.setTimeout(90_000);
  const { page, context } = await session(browser, A);
  await openReports(page);
  const total = card(page, 'Total Expenses');
  const period = page.getByLabel('Date range', { exact: true });
  for (const [label, amount] of [['Today', '₹1,000.01'], ['Last 7 days', '₹10,800.01'], ['Last 30 days', '₹11,250.51'], ['All time', '₹11,373.96']]) {
    await period.selectOption({ label });
    await expect(total).toContainText(amount);
    await expect(page.getByText(`Showing ${label}`)).toBeVisible();
  }
  for (const [preset, label] of [['this_month', 'This month'], ['last_month', 'Last month']]) {
    await period.selectOption({ label });
    const [y, m] = iso(0).split('-').map(Number);
    const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const wanted = key(new Date(y, m - 1 - (preset === 'last_month' ? 1 : 0), 1));
    const amounts = { [iso(-2)]: 900_000, [iso(0)]: 100_001, [iso(-1)]: 80_000, [iso(-10)]: 45_050, [iso(-40)]: 12_345 };
    const sum = Object.entries(amounts).reduce((n, [day, a]) => n + (day.startsWith(wanted) ? a : 0), 0);
    await expect(total).toContainText(rupees(sum));
  }
  await period.selectOption({ label: 'Custom range' });
  const form = page.getByRole('form', { name: 'Custom date range' });
  await form.getByLabel('Start date').fill(iso(-5));
  await form.getByLabel('End date').fill(iso(-10));
  await form.getByRole('button', { name: 'Apply' }).click();
  await expect(form.getByRole('alert')).toContainText('can’t be before');
  await form.getByLabel('Start date').fill(iso(-12));
  await form.getByLabel('End date').fill(iso(-10));
  await form.getByRole('button', { name: 'Apply' }).click();
  await expect(total).toContainText('₹450.50');
  await page.reload();
  await expect(total).toContainText('₹450.50');
  await form.getByRole('button', { name: 'Reset' }).click();
  await expect(total).toContainText('₹11,373.96');

  await page.getByRole('button', { name: /^Filters/ }).click();
  await page.getByRole('button', { name: 'Accommodation' }).click();
  await page.getByRole('button', { name: 'Food & Dining' }).click();
  await expect(total).toContainText('₹10,000.01');
  await page.getByLabel('Paid by').selectOption({ label: A.name });
  await expect(total).toContainText('₹9,000.00');
  await expect(card(page, 'Budget Remaining')).toContainText('-₹1,373.96'); // always the whole trip
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await page.getByLabel('Shared by').selectOption({ label: C.name });
  await expect(total).toContainText('₹10,450.51');
  await page.getByRole('textbox', { name: 'Minimum amount' }).fill('500');
  await page.getByRole('textbox', { name: 'Maximum amount' }).fill('1,000.01');
  await expect(total).toContainText('₹1,000.01');
  await expect(page.getByText(/shared by Chirag Member · from ₹500\.00 · up to ₹1,000\.01/)).toBeVisible();
  await page.getByRole('textbox', { name: 'Maximum amount' }).fill('1');
  await expect(page.getByText('Must be at least the minimum')).toBeVisible();
  await page.getByRole('textbox', { name: 'Minimum amount' }).fill('90000');
  await page.getByRole('textbox', { name: 'Maximum amount' }).fill('');
  await expect(page.getByText('No expenses match')).toBeVisible();
  await page.getByRole('button', { name: 'Show everything' }).click();
  await expect(total).toContainText('₹11,373.96');
  // A made-up address can't break it either.
  await page.goto(`/trips/${tripId}/reports?period=custom&from=2030-05-05&to=2030-01-01`);
  await expect(page.getByText('These filters can’t be used')).toBeVisible();
  await page.getByRole('alert').getByRole('button', { name: 'Reset filters' }).click();
  await expect(total).toContainText('₹11,373.96');
  await context.close();
});

test('15-17. the downloaded files hold the same numbers, and follow the filters', async ({ browser }) => {
  test.setTimeout(120_000);
  const { page, context } = await session(browser, D); // a viewer may export too
  await openReports(page);

  const expenses = await csv(page, /^Expenses/);
  expect(expenses).toHaveLength(5);
  expect(expenses.reduce((n, r) => n + Math.round(Number(r.Amount) * 100), 0)).toBe(TOTAL);
  const hotel = expenses.find((r) => r.Title === 'Beach hotel');
  expect(hotel).toMatchObject({ Date: iso(-2), Category: 'Accommodation', Amount: '9000.00', Currency: 'INR', 'Created by': A.name });
  expect(hotel['Payers (amount paid)']).toBe('Asha Admin (6000.00); Bina Member (3000.00)');
  expect(hotel['Participants (share)']).toBe('Asha Admin (3000.00); Bina Member (3000.00); Chirag Member (3000.00)');
  expect(expenses.map((r) => r.Title)).toContain("'=1+1 souvenirs"); // can't run as a formula

  const entries = await csv(page, /^Payments and shares/);
  for (const type of ['Paid', 'Share']) {
    expect(entries.filter((r) => r['Entry type'] === type).reduce((n, r) => n + Math.round(Number(r['Person amount']) * 100), 0)).toBe(TOTAL);
  }
  expect((await csv(page, /^Category summary/)).map((r) => [r.Category, r.Total])).toEqual([
    ['Accommodation', '9000.00'], ['Food & Dining', '1000.01'], ['Transportation', '800.00'], ['Activities & Adventure', '450.50'], ['Shopping', '123.45'],
  ]);
  const members = await csv(page, /^Member summary/);
  for (const [name, m] of Object.entries(dbMembers())) {
    const row = members.find((r) => r.Member === name);
    expect([row.Paid, row['Share of expenses'], row['Current balance (whole trip)']]).toEqual([plain(m.paid), plain(m.share), plain(m.balance)]);
  }
  expect((await csv(page, /^Budget summary/))[0]).toMatchObject({ 'Estimated budget': '10000.00', 'Over budget by': '1373.96', Status: 'Over budget' });

  const pdfButton = page.getByRole('button', { name: 'Export PDF' });
  const name = /^Tripzy_\w+_Phase_Nine_Trip_\d{4}-\d\d-\d\d\.pdf$/;
  const text = pdfText(await saved(page, () => pdfButton.click(), name));
  for (const part of ['Phase Nine Trip', '₹11,373.96', '₹2,274.79', '₹1,373.96', 'Beach hotel', 'Accommodation', '79.13%', A.name, B.name, C.name, '₹500.00']) {
    expect(text, part).toContain(part);
  }
  expect(text).not.toContain('Mistake'); // deleted
  expect(text).not.toContain('₹123.00'); // never confirmed
  expect(text).not.toContain('@example.com');

  await page.goto(`/trips/${tripId}/reports?category=transportation&period=last_7_days`);
  await expect(card(page, 'Total Expenses')).toContainText('₹800.00');
  expect((await csv(page, /^Expenses/)).map((r) => r.Title)).toEqual(['Taxi']);
  const filtered = pdfText(await saved(page, () => pdfButton.click(), name));
  expect(filtered).toContain('Taxi');
  expect(filtered).not.toContain('Beach hotel');

  // Failing downloads say so, and save nothing.
  await page.route('**/reports/export/**', (route) => route.abort());
  await pdfButton.click();
  await expect(page.getByText('The report wasn’t downloaded')).toBeVisible();
  await expect(pdfButton).toBeEnabled();
  await context.close();
});

test('18. nobody else can read or export it', async ({ browser, request }) => {
  const { page, context } = await session(browser, X);
  await page.goto(`/trips/${tripId}/reports`);
  await expect(page.getByText('Trip not found')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Export/ })).toHaveCount(0);
  for (const path of ['overview', 'summary', 'categories', 'members', `members/${ids[A.email]}`, 'trends', 'budget', 'top-expenses', 'export/csv', 'export/pdf']) {
    const url = `/api/v1/trips/${tripId}/reports/${path}`;
    expect((await request.get(url, { headers: headers[X.email] })).status(), path).toBe(404);
    expect((await request.get(url)).status(), path).toBe(401);
    for (const who of [A, B, D]) expect((await request.get(url, { headers: headers[who.email] })).status(), `${path} ${who.name}`).toBe(200);
  }
  expect((await request.get(`/api/v1/trips/${tripId}/reports/members/${ids[X.email]}`, { headers: headers[A.email] })).status()).toBe(404);
  await context.close();
});

test('live: expenses, payments and the budget change the open page; trips can be switched', async ({ browser, request }) => {
  test.setTimeout(90_000);
  const { page, context } = await session(browser, B);
  const total = card(page, 'Total Expenses');
  const soon = { timeout: 8000 }; // well under the 30 s polling interval
  await openReports(page);
  await expect(total).toContainText('₹11,373.96');
  await page.waitForTimeout(1500); // the live connection
  const lunch = await addExpense(request, A, 'Live lunch', 'food_dining', 30_000, iso(0), [[A, 30_000]], [[A], [B]]);
  await expect(total).toContainText('₹11,673.96', soon);
  await send(request, A, `/trips/${tripId}/expenses/${lunch.id}`, { version: lunch.version, amount_minor: 40_000, payers: [{ user_id: ids[A.email], amount_minor: 40_000 }] }, 'patch');
  await expect(total).toContainText('₹11,773.96', soon);
  expect((await request.delete(`/api/v1/trips/${tripId}/expenses/${lunch.id}`, { headers: headers[A.email] })).ok()).toBe(true);
  await expect(total).toContainText('₹11,373.96', soon);

  const pending = (await get(request, A, `/trips/${tripId}/settlements?status=pending`)).items[0];
  await send(request, PEOPLE.find((p) => ids[p.email] === pending.receiver.id), `/trips/${tripId}/settlements/${pending.id}/confirm`);
  const after = dbMembers();
  for (const [name, m] of Object.entries(after)) await expect(tableRow(page, 'Member spending', name)).toContainText(balanceWords(m.balance), soon);

  await send(request, A, `/trips/${tripId}`, { estimated_budget: '20000' }, 'patch');
  await expect(card(page, 'Budget Remaining')).toContainText('₹8,626.04', soon);
  await expect(page.getByText(/Over budget by/)).toHaveCount(0);

  const other = await send(request, B, '/trips', { name: 'Another Trip', destination: 'Pune', cover_id: 'cover-beach', start_date: iso(0), end_date: iso(2) });
  await page.reload();
  await page.getByLabel('Date range', { exact: true }).selectOption({ label: 'Last 7 days' });
  await page.getByLabel('Trip', { exact: true }).selectOption({ label: 'Another Trip' });
  await expect(page).toHaveURL(new RegExp(`/trips/${other.id}/reports\\?period=last_7_days$`));
  await expect(page.getByText('No expenses match')).toBeVisible();
  await expect(card(page, 'Budget Remaining')).toContainText('No budget set');
  await page.goBack();
  await expect(total).toContainText('₹10,800.01');
  await context.close();
});

test('fits every screen', async ({ browser, request }) => {
  test.setTimeout(240_000);
  // Long names, large amounts and every category.
  const { items } = await get(request, A, `/trips/${tripId}/expense-categories`);
  for (const [i, c] of items.entries()) {
    await addExpense(request, A, `A rather long expense title for ${c.name} that has to wrap somewhere ${i}`, c.id, 1_234_567 * (i + 1), iso(-i - 1), [[A, 1_234_567 * (i + 1)]], [[A], [B], [C]]);
  }
  const { page, context } = await session(browser, A);
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932], [768, 1024], [1024, 768], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    await openReports(page, '?min=1');
    await page.waitForLoadState('networkidle');
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await overflow(), `${width}px`).toBeLessThanOrEqual(0);
    for (const chart of await page.locator('.recharts-surface').all()) {
      const box = await chart.boundingBox();
      if (box) expect(box.x >= -1 && box.x + box.width <= width + 1, `chart at ${width}px`).toBe(true);
    }
    await page.screenshot({ path: join(shotsDir, `p9-${width}.png`), fullPage: true });
    await page.getByRole('button', { name: 'Export CSV' }).click();
    const box = await page.getByRole('dialog').boundingBox();
    expect(box.x >= 0 && box.width <= width && box.height <= height).toBe(true);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^View Asha Admin/ }).click();
    await expect(page.getByRole('dialog')).toContainText('By category');
    expect(await overflow(), `dialog at ${width}px`).toBeLessThanOrEqual(0);
    await page.keyboard.press('Escape');
  }
  await context.close();
});

test('someone removed while reading loses the page at once', async ({ browser, request }) => {
  const { page, context } = await session(browser, C);
  await openReports(page);
  await page.waitForTimeout(1500);
  const row = (await get(request, A, `/trips/${tripId}/members`)).items.find((m) => m.user.id === ids[C.email]);
  expect((await request.delete(`/api/v1/trips/${tripId}/members/${row.id}`, { headers: headers[A.email] })).ok()).toBe(true);
  await expect(page.getByText('Trip not found')).toBeVisible({ timeout: 10_000 });
  expect((await request.get(`/api/v1/trips/${tripId}/reports/export/pdf`, { headers: headers[C.email] })).status()).toBe(404);
  // Their past spending stays in the numbers.
  const former = (await get(request, A, `/trips/${tripId}/reports/members`)).members.find((m) => m.user.id === ids[C.email]);
  expect(former).toMatchObject({ is_active_member: false, role: null });
  await context.close();
});
