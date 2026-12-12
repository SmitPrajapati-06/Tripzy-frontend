import { expect, test } from '@playwright/test';
import { waitForLink } from './mailbox.js';

// Runs against the isolated E2E backend (fresh SQLite DB, see start-backend.mjs).
const PASSWORD = 'Sup3r$ecret!';
const stamp = Date.now();
const OWNER = { name: 'Priya Sharma', email: `priya.trips.${stamp}@example.com` };
const STRANGER = { name: 'Sam Outsider', email: `sam.trips.${stamp}@example.com` };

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

async function login(page, email) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

const pickCover = (page, name) => page.locator('label', { has: page.getByRole('radio', { name }) }).click();

test('complete Phase 2 trip journey', async ({ page, browser, request }) => {
  test.setTimeout(180_000);
  await createVerifiedUser(request, OWNER);
  await createVerifiedUser(request, STRANGER);
  let tripUrl;

  await test.step('1–2. log in and open the dashboard', async () => {
    await login(page, OWNER.email);
    await expect(page.getByRole('heading', { name: 'Welcome back, Priya!' })).toBeVisible();
    await expect(page.getByText('No trips yet')).toBeVisible();
  });

  await test.step('3. start creating a trip', async () => {
    await page.getByRole('link', { name: 'Create your first trip' }).click();
    await expect(page).toHaveURL(/\/trips\/new$/);
    await page.getByRole('button', { name: 'Create trip' }).click();
    await expect(page.getByText('Trip name is required')).toBeVisible(); // client validation
    await expect(page.getByText('Choose a cover image')).toBeVisible();
  });

  await test.step('4. select a cover', async () => {
    await pickCover(page, 'Sunny Beach');
    await expect(page.getByRole('radio', { name: 'Sunny Beach' })).toBeChecked();
    await expect(page.getByAltText('Sunny Beach cover preview')).toBeVisible();
  });

  await test.step('5–6. enter trip information and save', async () => {
    await page.getByLabel('Trip name').fill('  Goa   Getaway ');
    await page.getByLabel('Destination').fill('Goa, India');
    await page.getByLabel('Start date').fill(iso(30));
    await page.getByLabel('End date').fill(iso(34));
    await page.getByLabel('Estimated budget (optional)').fill('45000');
    await page.getByLabel('Description (optional)').fill('Beaches, seafood and sunsets.');
    await page.getByRole('button', { name: 'Create trip' }).click();
    await expect(page.getByText('"Goa Getaway" is ready. Bon voyage!')).toBeVisible();
    await expect(page).toHaveURL(/\/trips\/[0-9a-f-]{36}$/);
    tripUrl = new URL(page.url()).pathname;
  });

  await test.step('7. the trip appears in My Trips', async () => {
    await page.getByRole('navigation', { name: 'Main' }).first().getByRole('link', { name: 'Trips' }).click();
    await expect(page).toHaveURL(/\/trips$/);
    const card = page.locator('article', { has: page.getByRole('link', { name: 'Goa Getaway' }) });
    await expect(card).toBeVisible();
    await expect(card.getByText('Goa, India')).toBeVisible();
    await expect(card.getByText('Upcoming')).toBeVisible();
    await expect(card.getByText('₹45,000')).toBeVisible();
    await page.getByLabel('Search trips').fill('nothing-like-this');
    await expect(page.getByText('No trips match your search')).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(card).toBeVisible();
  });

  await test.step('8. open trip details', async () => {
    await page.getByRole('link', { name: 'Goa Getaway' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Goa Getaway' })).toBeVisible();
    await expect(page.getByText('Beaches, seafood and sunsets.')).toBeVisible();
    await expect(page.getByRole('definition').filter({ hasText: /^1 member$/ })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Trip sections' }).getByRole('link', { name: 'Expenses' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Trip sections' }).getByRole('link', { name: 'Settlements' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Trip sections' }).getByRole('link', { name: 'Reports' })).toBeVisible();
  });

  await test.step('9–10. edit the trip and change its cover', async () => {
    await page.getByRole('link', { name: 'Edit trip' }).click();
    await expect(page.getByLabel('Trip name')).toHaveValue('Goa Getaway');
    await page.getByLabel('Trip name').fill('Goa Getaway 2.0');
    // Moving the start into the past makes the trip active automatically.
    await page.getByLabel('Start date').fill(iso(-1));
    await page.getByLabel('End date').fill(iso(3));
    await pickCover(page, 'Party Night');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Trip updated.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Goa Getaway 2.0' })).toBeVisible();
    await expect(page.locator('main [data-status="active"]').first()).toBeVisible();
  });

  await test.step('11. change the status (complete, then reopen and complete)', async () => {
    await page.getByRole('link', { name: 'Settings' }).click();
    await page.getByRole('button', { name: 'Mark as completed' }).click();
    await expect(page.getByText('Trip marked as completed.')).toBeVisible();
    await page.getByRole('button', { name: 'Reopen trip' }).click();
    await expect(page.getByText('Trip reopened.')).toBeVisible();
    await page.getByRole('button', { name: 'Mark as completed' }).click();
    await expect(page.getByRole('button', { name: 'Reopen trip' })).toBeVisible();
  });

  await test.step('12. archive the trip', async () => {
    await page.getByRole('button', { name: 'Archive trip' }).click();
    await page.getByRole('dialog', { name: 'Archive this trip?' }).getByRole('button', { name: 'Archive trip' }).click();
    await expect(page.getByText('Trip archived.')).toBeVisible();
    await expect(page.getByText('Read-only')).toBeVisible();
    await page.goto('/trips');
    await expect(page.getByText('No trips yet')).toBeVisible(); // archived trips leave the main list
    await page.getByRole('link', { name: /Archived/ }).click();
    await expect(page.getByRole('link', { name: 'Goa Getaway 2.0' })).toBeVisible();
  });

  await test.step('13. restore the trip', async () => {
    await page.getByRole('link', { name: 'Goa Getaway 2.0' }).click();
    await page.getByRole('link', { name: 'Settings' }).click();
    await page.getByRole('button', { name: 'Restore trip' }).click();
    await expect(page.getByText('Trip restored.')).toBeVisible();
    await expect(page.locator('main [data-status="completed"]').first()).toBeVisible(); // back to its previous status
  });

  await test.step('14. data persists after a full refresh', async () => {
    await page.goto(tripUrl);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Goa Getaway 2.0' })).toBeVisible();
    await expect(page.locator('main [data-status="completed"]').first()).toBeVisible();
    await expect(page.locator('main img[src*="cover-party"]').first()).toBeVisible();
    await page.goto('/trips');
    await expect(page.getByRole('link', { name: 'Goa Getaway 2.0' })).toBeVisible();
  });

  await test.step('15. another account cannot open the trip', async () => {
    const context = await browser.newContext();
    const other = await context.newPage();
    await login(other, STRANGER.email);
    await other.goto(tripUrl);
    await expect(other.getByText('Trip not found')).toBeVisible();
    await expect(other.getByText('Goa Getaway 2.0')).toHaveCount(0);
    await other.goto(`${tripUrl}/settings`);
    await expect(other.getByText('Trip not found')).toBeVisible();
    await other.goto('/trips');
    await expect(other.getByText('No trips yet')).toBeVisible();

    // The API refuses too, for reads and writes (not just the UI).
    const token = await other.evaluate(async () => {
      const r = await fetch('/api/v1/auth/refresh', { method: 'POST', headers: { 'X-Tripzy-Client': 'web' }, credentials: 'include' });
      return (await r.json()).access_token;
    });
    const tripId = tripUrl.split('/').pop();
    const auth = { Authorization: `Bearer ${token}` };
    expect((await other.request.get(`/api/v1/trips/${tripId}`, { headers: auth })).status()).toBe(404);
    expect((await other.request.patch(`/api/v1/trips/${tripId}`, { headers: auth, data: { name: 'Hijacked' } })).status()).toBe(404);
    expect((await other.request.delete(`/api/v1/trips/${tripId}`, { headers: auth })).status()).toBe(404);
    await context.close();

    await page.goto(tripUrl);
    await expect(page.getByRole('heading', { level: 1, name: 'Goa Getaway 2.0' })).toBeVisible(); // untouched
  });

  await test.step('delete with confirmation (creator only)', async () => {
    await page.goto(`${tripUrl}/settings`);
    await page.getByRole('button', { name: 'Delete trip' }).click();
    const dialog = page.getByRole('dialog', { name: 'Delete this trip?' });
    await expect(dialog.getByRole('button', { name: 'Delete trip' })).toBeDisabled();
    await dialog.getByRole('textbox').fill('Goa Getaway 2.0');
    await dialog.getByRole('button', { name: 'Delete trip' }).click();
    await expect(page).toHaveURL(/\/trips$/);
    await expect(page.getByText('No trips yet')).toBeVisible();
    await page.goto(tripUrl);
    await expect(page.getByText('Trip not found')).toBeVisible();
  });
});
