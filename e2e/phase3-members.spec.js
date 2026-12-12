import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { lastMail, waitForLink } from './mailbox.js';

// Runs against the isolated E2E backend (fresh SQLite DB, MAIL_BACKEND=file; see start-backend.mjs).
const PASSWORD = 'Sup3r$ecret!';
const stamp = Date.now();
const user = (key, name) => ({ name, email: `${key}.p3.${stamp}@example.com` });
const ADMIN = user('admin', 'Asha Admin');
const BOB = user('bob', 'Bob Builder');
const CARA = user('cara', 'Cara Linkjoin');
const VIC = user('vic', 'Vic Viewer');
const DEV = user('dev', 'Dev Later');
const shotsDir = join(dirname(fileURLToPath(import.meta.url)), '.tmp', 'screens');
mkdirSync(shotsDir, { recursive: true });

const iso = (offsetDays) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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

async function fillLogin(page, email) {
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

async function login(page, email) {
  await page.goto('/login');
  await fillLogin(page, email);
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function assertNoHorizontalScroll(page, label) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `${label} overflows horizontally`).toBeLessThanOrEqual(innerWidth);
}

let tripId;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request }) => {
  for (const u of [ADMIN, BOB, CARA, VIC, DEV]) await createVerifiedUser(request, u);
  const headers = await apiToken(request, ADMIN.email);
  const res = await request.post('/api/v1/trips', {
    headers,
    data: { name: 'Goa Crew Trip', destination: 'Goa, India', cover_id: 'cover-friends', start_date: iso(20), end_date: iso(24) },
  });
  expect(res.status()).toBe(201);
  tripId = (await res.json()).id;
});

test('Scenario 1: email invitation (invite, receive, sign in, accept)', async ({ page, browser }) => {
  await test.step('the creator is the trip admin', async () => {
    await login(page, ADMIN.email);
    await page.goto(`/trips/${tripId}/members`);
    const me = page.getByRole('list', { name: 'Trip members' }).getByRole('listitem');
    await expect(me).toHaveCount(1);
    await expect(me.getByText('Admin', { exact: true })).toBeVisible();
    await expect(me.getByText('Creator')).toBeVisible();
  });

  await test.step('admin invites Bob by email as Member', async () => {
    await page.getByRole('button', { name: 'Invite members' }).click();
    const dialog = page.getByRole('dialog', { name: 'Invite members' });
    await dialog.getByLabel('Email address').fill(BOB.email);
    await expect(dialog.getByLabel('Role')).toHaveValue('member');
    await dialog.getByRole('button', { name: 'Send invitations' }).click();
    // MAIL_BACKEND=file: the UI must say honestly that the email was not delivered.
    const results = page.getByRole('list', { name: 'Invitation results' });
    await expect(results.getByText(BOB.email)).toBeVisible();
    await expect(results.getByText('Created, email not delivered')).toBeVisible();
    await page.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('tab', { name: /Invitations/ }).click();
    await expect(page.getByRole('list', { name: 'Email invitations' }).getByText(BOB.email)).toBeVisible();
  });

  const bobContext = await browser.newContext();
  const bobPage = await bobContext.newPage();
  await test.step('Bob receives a branded email and opens the link signed out', async () => {
    const link = await waitForLink({ to: BOB.email, subject: 'invited you', path: '/invite' });
    const mail = lastMail(BOB.email, 'invited you');
    expect(mail.subject).toContain('Goa Crew Trip');
    expect(mail.body).toContain('Accept invitation');
    expect(mail.body).toContain('Asha Admin');
    await bobPage.goto(link);
    await expect(bobPage.getByRole('heading', { name: 'Goa Crew Trip' })).toBeVisible();
    await expect(bobPage).toHaveURL(/\/invite$/); // token removed from the address bar
    await expect(bobPage.getByText('Asha Admin')).toBeVisible();
  });

  await test.step('Bob signs in, comes back to the invitation and accepts', async () => {
    await bobPage.getByRole('link', { name: 'Sign in to accept' }).click();
    await fillLogin(bobPage, BOB.email);
    await expect(bobPage).toHaveURL(/\/invite$/);
    await bobPage.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(bobPage).toHaveURL(new RegExp(`/trips/${tripId}$`));
    await expect(bobPage.getByRole('heading', { level: 1, name: 'Goa Crew Trip' })).toBeVisible();
  });

  await test.step('Bob appears in the member list with the Member role', async () => {
    await page.reload();
    await page.getByRole('tab', { name: /^Members/ }).click();
    const row = page.getByRole('list', { name: 'Trip members' }).getByRole('listitem').filter({ hasText: BOB.name });
    await expect(row.getByText('Member', { exact: true })).toBeVisible();
    await expect(row.getByText(BOB.email)).toBeVisible();
  });

  await test.step('the used email link cannot be used again', async () => {
    const link = await waitForLink({ to: BOB.email, subject: 'invited you', path: '/invite' });
    await bobPage.goto(link);
    await expect(bobPage.getByText("You're already a member of this trip")).toBeVisible();
  });
  await bobContext.close();
});

test('Scenario 2: shareable invitation link', async ({ page, browser }) => {
  let url;
  await test.step('admin generates and copies a link', async () => {
    await login(page, ADMIN.email);
    await page.goto(`/trips/${tripId}/members`);
    await page.getByRole('button', { name: 'Create invitation link' }).click();
    const dialog = page.getByRole('dialog', { name: 'Create an invitation link' });
    await dialog.getByLabel('Usage limit').selectOption('5');
    await dialog.getByRole('button', { name: 'Generate link' }).click();
    const ready = page.getByRole('dialog', { name: 'Your invitation link is ready' });
    url = await ready.getByLabel('Invitation link').inputValue();
    expect(url).toMatch(/\/invite\?token=[\w-]{40,}$/);
    await ready.getByRole('button', { name: 'Copy link' }).click();
    await expect(ready.getByText(/Link copied|Couldn't copy automatically/)).toBeVisible();
    await ready.getByRole('button', { name: 'Done' }).click();
  });

  await test.step('Cara opens the link, signs in and joins', async () => {
    const ctx = await browser.newContext();
    const cara = await ctx.newPage();
    await cara.goto(url);
    await expect(cara.getByRole('heading', { name: 'Goa Crew Trip' })).toBeVisible();
    await cara.getByRole('link', { name: 'Sign in to accept' }).click();
    await fillLogin(cara, CARA.email);
    await cara.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(cara).toHaveURL(new RegExp(`/trips/${tripId}$`));
    await ctx.close();
  });

  await test.step('link usage is updated', async () => {
    await page.getByRole('tab', { name: /Links/ }).click();
    await expect(page.getByRole('list', { name: 'Invitation links' }).getByText('1 of 5 uses')).toBeVisible();
  });
});

test('Scenario 3: role permissions are enforced by the backend', async ({ page, request }) => {
  const bob = await apiToken(request, BOB.email);
  const attempt = () =>
    request.post(`/api/v1/trips/${tripId}/invitations`, { headers: bob, data: { emails: [DEV.email], role: 'member' } });

  await test.step('a Member cannot invite', async () => {
    expect((await attempt()).status()).toBe(403);
  });

  await test.step('admin promotes Bob to Admin in the UI', async () => {
    await login(page, ADMIN.email);
    await page.goto(`/trips/${tripId}/members`);
    await page.getByRole('button', { name: `Actions for ${BOB.name}` }).click();
    await page.getByRole('menuitem', { name: 'Change role' }).click();
    const dialog = page.getByRole('dialog', { name: `Change ${BOB.name}'s role` });
    await dialog.getByRole('radio', { name: /Admin/ }).check();
    await dialog.getByRole('button', { name: 'Save role' }).click();
    await expect(page.getByText(`${BOB.name} is now an Admin.`)).toBeVisible();
  });

  await test.step('the new Admin can now invite', async () => {
    const res = await attempt();
    expect(res.status()).toBe(200);
    expect((await res.json()).results[0].outcome).toBe('email_not_delivered');
  });
});

test('Scenario 4: viewer restrictions', async ({ page, request }) => {
  const admin = await apiToken(request, ADMIN.email);
  const res = await request.post(`/api/v1/trips/${tripId}/invitations`, { headers: admin, data: { emails: [VIC.email], role: 'viewer' } });
  expect(res.status()).toBe(200);
  const vic = await apiToken(request, VIC.email);
  const mine = await (await request.get('/api/v1/invitations/mine', { headers: vic })).json();
  expect(mine).toHaveLength(1);

  await test.step('Vic accepts from the dashboard', async () => {
    await login(page, VIC.email);
    await expect(page.getByRole('heading', { name: 'Trip invitations' })).toBeVisible();
    await page.getByRole('button', { name: 'Accept invitation to Goa Crew Trip' }).click();
    await expect(page).toHaveURL(new RegExp(`/trips/${tripId}$`));
  });

  await test.step('Vic sees the trip but no admin or write actions', async () => {
    await expect(page.getByRole('heading', { level: 1, name: 'Goa Crew Trip' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Edit trip' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Settings/ })).toHaveCount(0);
    await page.getByRole('link', { name: /^Members/ }).click();
    await expect(page.getByRole('list', { name: 'Trip members' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Invite members' })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: /Invitations/ })).toHaveCount(0);
    // Others' email addresses are not shown to non-admins.
    await expect(page.getByText(ADMIN.email)).toHaveCount(0);
  });

  await test.step('the backend rejects every write Vic attempts', async () => {
    const trip = await (await request.get(`/api/v1/trips/${tripId}`, { headers: vic })).json();
    expect(trip.my_role).toBe('viewer');
    expect(trip.permissions).not.toContain('expense:add');
    expect((await request.patch(`/api/v1/trips/${tripId}`, { headers: vic, data: { name: 'Hacked' } })).status()).toBe(403);
    expect((await request.post(`/api/v1/trips/${tripId}/invitation-links`, { headers: vic, data: {} })).status()).toBe(403);
    const members = await (await request.get(`/api/v1/trips/${tripId}/members`, { headers: vic })).json();
    const adminRow = members.items.find((m) => m.user.full_name === ADMIN.name);
    expect((await request.patch(`/api/v1/trips/${tripId}/members/${adminRow.id}/role`, { headers: vic, data: { role: 'viewer' } })).status()).toBe(403);
    expect((await request.delete(`/api/v1/trips/${tripId}/members/${adminRow.id}`, { headers: vic })).status()).toBe(403);
  });
});

test('Scenario 5: invitation security', async ({ page, request }) => {
  const admin = await apiToken(request, ADMIN.email);
  const created = await (await request.post(`/api/v1/trips/${tripId}/invitation-links`, { headers: admin, data: { max_uses: 3 } })).json();

  await test.step('revoked links show the revoked state and cannot be accepted', async () => {
    expect((await request.post(`/api/v1/trips/${tripId}/invitation-links/${created.invitation.id}/revoke`, { headers: admin })).status()).toBe(200);
    await login(page, DEV.email);
    await page.goto(new URL(created.url).pathname + new URL(created.url).search);
    await expect(page.getByText('This invitation was cancelled')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Accept invitation' })).toHaveCount(0);
    const dev = await apiToken(request, DEV.email);
    const token = new URL(created.url).searchParams.get('token');
    const res = await request.post('/api/v1/invitations/accept', { headers: dev, data: { token } });
    expect(res.status()).toBe(410);
  });

  await test.step('modified and invalid tokens are rejected', async () => {
    const token = new URL(created.url).searchParams.get('token');
    const tampered = token.slice(0, -2) + (token.endsWith('AA') ? 'BB' : 'AA');
    await page.goto(`/invite?token=${tampered}`);
    await expect(page.getByText("This invitation link isn't valid")).toBeVisible();
    const dev = await apiToken(request, DEV.email);
    expect((await request.post('/api/v1/invitations/accept', { headers: dev, data: { token: tampered } })).status()).toBe(404);
    expect((await request.post('/api/v1/invitations/accept', { headers: dev, data: { token: 'bad token' } })).status()).toBe(422);
  });

  await test.step('an email invitation cannot be accepted by another account', async () => {
    const link = await waitForLink({ to: DEV.email, subject: 'invited you', path: '/invite' });
    const token = new URL(link).searchParams.get('token');
    const cara = await apiToken(request, CARA.email);
    const res = await request.post('/api/v1/invitations/accept', { headers: cara, data: { token } });
    expect(res.status()).toBe(403);
    expect((await res.json()).error.code).toBe('invitation_email_mismatch');
  });

  await test.step('the trip id alone never grants access', async () => {
    const dev = await apiToken(request, DEV.email);
    expect((await request.get(`/api/v1/trips/${tripId}`, { headers: dev })).status()).toBe(404);
    expect((await request.get(`/api/v1/trips/${tripId}/members`, { headers: dev })).status()).toBe(404);
  });
});

test('Scenario 6: last admin protection', async ({ page, request }) => {
  // A fresh trip with a single admin.
  const admin = await apiToken(request, ADMIN.email);
  const solo = await (
    await request.post('/api/v1/trips', {
      headers: admin,
      data: { name: 'Solo Admin Trip', destination: 'Pune', cover_id: 'cover-city', start_date: iso(5), end_date: iso(6) },
    })
  ).json();
  const members = await (await request.get(`/api/v1/trips/${solo.id}/members`, { headers: admin })).json();
  const myId = members.items[0].id;

  const removed = await request.delete(`/api/v1/trips/${solo.id}/members/${myId}`, { headers: admin });
  expect(removed.status()).toBe(409);
  expect((await removed.json()).error.code).toBe('last_admin');
  const downgraded = await request.patch(`/api/v1/trips/${solo.id}/members/${myId}/role`, { headers: admin, data: { role: 'member' } });
  expect(downgraded.status()).toBe(409);

  await login(page, ADMIN.email);
  await page.goto(`/trips/${solo.id}/members`);
  await page.getByRole('button', { name: `Actions for ${ADMIN.name}` }).click();
  await page.getByRole('menuitem', { name: 'Leave trip' }).click();
  await page.getByRole('button', { name: 'Leave trip' }).click();
  await expect(page.getByText(/only admin/)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/trips/${solo.id}/members$`));
});

test('Scenario 7: member screens are responsive', async ({ page, request }) => {
  test.setTimeout(240_000);
  const VIEWPORTS = [
    { name: 'w320', width: 320, height: 640 },
    { name: 'w375', width: 375, height: 740 },
    { name: 'w430', width: 430, height: 932 },
    { name: 'w768', width: 768, height: 1024 },
    { name: 'w1024', width: 1024, height: 768 },
    { name: 'w1440', width: 1440, height: 900 },
    { name: 'w1920', width: 1920, height: 1080 },
  ];
  const admin = await apiToken(request, ADMIN.email);
  const link = await (await request.post(`/api/v1/trips/${tripId}/invitation-links`, { headers: admin, data: {} })).json();
  const invitePath = new URL(link.url).pathname + new URL(link.url).search;
  await login(page, ADMIN.email);

  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const view of ['', '?view=invitations', '?view=links', '?view=history']) {
      await page.goto(`/trips/${tripId}/members${view}`);
      await expect(page.getByRole('tabpanel')).toBeVisible();
      await page.waitForLoadState('networkidle');
      await assertNoHorizontalScroll(page, `members${view} @ ${vp.name}`);
      await page.screenshot({ path: join(shotsDir, `p3-${vp.name}-members${view.replace(/\W/g, '_')}.png`), fullPage: true });
    }

    // The actions menu and the invite modal stay inside the viewport.
    await page.goto(`/trips/${tripId}/members`);
    await page.getByRole('button', { name: `Actions for ${BOB.name}` }).click();
    const menu = page.getByRole('menu');
    const box = await menu.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Invite members' }).click();
    const dialog = page.getByRole('dialog', { name: 'Invite members' });
    await expect(dialog.getByRole('button', { name: 'Send invitations' })).toBeInViewport();
    const dbox = await dialog.boundingBox();
    expect(dbox.x).toBeGreaterThanOrEqual(0);
    expect(dbox.x + dbox.width).toBeLessThanOrEqual(vp.width + 0.5);
    await assertNoHorizontalScroll(page, `invite dialog @ ${vp.name}`);
    await page.screenshot({ path: join(shotsDir, `p3-${vp.name}-invite-dialog.png`) });
    await page.keyboard.press('Escape');

    await page.goto(invitePath);
    await expect(page.getByRole('heading', { name: 'Goa Crew Trip' })).toBeVisible();
    await assertNoHorizontalScroll(page, `invite page @ ${vp.name}`);
    await page.screenshot({ path: join(shotsDir, `p3-${vp.name}-invite-page.png`), fullPage: true });
  }
});
