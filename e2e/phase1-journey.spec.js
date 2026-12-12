import { expect, test } from '@playwright/test';
import { countMail, waitForLink } from './mailbox.js';

const EMAIL = `alex.e2e.${Date.now()}@example.com`;
const PASSWORD = 'Sup3r$ecret!';
const NEW_PASSWORD = 'Fr3sh$Passw0rd';
const RESET_PASSWORD = 'Res3t$Passw0rd';

async function login(page, email, password, { remember = false } = {}) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  if (remember) await page.getByLabel(/Remember me/).check();
  await page.getByRole('button', { name: 'Sign in' }).click();
}

async function logoutViaMenu(page) {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  const dialog = page.getByRole('dialog', { name: 'Log out of Tripzy?' });
  await dialog.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login$/);
}

test('complete Phase 1 journey', async ({ page, request }) => {
  test.setTimeout(180_000);
  await test.step('1. register a new user', async () => {
    await page.goto('/register');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('Full name is required')).toBeVisible(); // client-side validation
    await page.getByLabel('Full name').fill('Alex Rivera');
    await page.getByLabel('Email address').fill(EMAIL);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByLabel('Confirm password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/check-email$/);
    await expect(page.getByRole('heading', { name: 'Check your inbox' })).toBeVisible();
    await expect(page.getByText(EMAIL)).toBeVisible();
  });

  await test.step('unverified account cannot sign in', async () => {
    await login(page, EMAIL, PASSWORD);
    await expect(page.getByText('Verify your email first')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  await test.step('2. verify the email', async () => {
    const link = await waitForLink({ to: EMAIL, subject: 'verify', path: '/verify-email' });
    await page.goto(link);
    await expect(page.getByRole('heading', { name: "You're verified!" })).toBeVisible();
    await expect(page).not.toHaveURL(/token=/); // token stripped from the address bar
    // Single use: opening the same link again fails.
    await page.goto(link);
    await expect(page.getByRole('heading', { name: 'Link already used' })).toBeVisible();
  });

  await test.step('3–4. log in and open the dashboard', async () => {
    await login(page, EMAIL, PASSWORD, { remember: true });
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { name: 'Welcome back, Alex!' })).toBeVisible();
    await expect(page.getByText('No trips yet')).toBeVisible();
  });

  await test.step('session survives a full page reload (refresh cookie)', async () => {
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Welcome back, Alex!' })).toBeVisible();
  });

  await test.step('5. view the profile', async () => {
    await page.getByRole('link', { name: 'Profile', exact: true }).first().click();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByRole('heading', { name: 'Alex Rivera' })).toBeVisible();
    await expect(page.getByText(/Verified ·/)).toBeVisible();
    await expect(page.getByText('active', { exact: true })).toBeVisible();
  });

  await test.step('6. change the avatar', async () => {
    await page.getByRole('link', { name: 'Change avatar' }).click();
    const picker = page.getByRole('radiogroup', { name: 'Choose your avatar' });
    await expect(picker.getByRole('radio')).toHaveCount(25);
    await picker.getByRole('radio', { name: 'Kai' }).click();
    await expect(picker.getByRole('radio', { name: 'Kai' })).toHaveAttribute('aria-checked', 'true');
    // Keyboard navigation moves the selection.
    await page.keyboard.press('ArrowRight');
    await expect(picker.getByRole('radio', { name: 'Zuri' })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: 'Save avatar' }).click();
    await expect(page.getByText('Looking good as Zuri!')).toBeVisible();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByRole('img', { name: "Alex Rivera's avatar" }).first()).toBeVisible();
  });

  await test.step('7. update the name', async () => {
    await page.getByRole('link', { name: 'Edit profile' }).click();
    const name = page.getByLabel('Full name');
    await name.fill('A');
    await name.blur();
    await expect(page.getByText('Name must be at least 2 characters')).toBeVisible();
    await name.fill('Alex Morgan');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Your name has been updated.')).toBeVisible();
    await page.goto('/profile');
    await expect(page.getByRole('heading', { name: 'Alex Morgan' })).toBeVisible();
  });

  await test.step('8. change the password', async () => {
    await page.goto('/profile/password');
    await page.getByLabel('Current password').fill('Wrong$Pass1');
    await page.getByLabel('New password', { exact: true }).fill(NEW_PASSWORD);
    await page.getByLabel('Confirm new password').fill(NEW_PASSWORD);
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByText('Your current password is incorrect.')).toBeVisible();
    await page.getByLabel('Current password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByText('Password changed. Other devices have been signed out.')).toBeVisible();
    await expect(page).toHaveURL(/\/profile$/);
    // Still signed in on this device after the password change.
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Alex Morgan' })).toBeVisible();
  });

  await test.step('9. log out', async () => {
    await logoutViaMenu(page);
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login$/); // protected route redirect
  });

  await test.step('10. log in again with the updated password', async () => {
    await login(page, EMAIL, PASSWORD);
    await expect(page.getByText('Incorrect email or password.')).toBeVisible();
    await login(page, EMAIL, NEW_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { name: 'Welcome back, Alex!' })).toBeVisible();
    await logoutViaMenu(page);
  });

  await test.step('11. forgot password', async () => {
    await page.goto('/login');
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await page.getByLabel('Email address').fill(EMAIL);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();

    // Unknown emails get the same response and no email is sent.
    await page.getByRole('button', { name: 'Use a different email' }).click();
    await page.getByLabel('Email address').fill('nobody.here@example.com');
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    expect(countMail('nobody.here@example.com', 'reset')).toBe(0);

    const link = await waitForLink({ to: EMAIL, subject: 'reset', path: '/reset-password' });
    await page.goto(link);
    await expect(page).not.toHaveURL(/token=/);
    await page.getByLabel('New password', { exact: true }).fill(RESET_PASSWORD);
    await page.getByLabel('Confirm new password').fill(RESET_PASSWORD);
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.getByRole('heading', { name: 'Password updated' })).toBeVisible();

    // The reset link is single use.
    await page.goto(link);
    await page.getByLabel('New password', { exact: true }).fill('An0ther$Passw0rd');
    await page.getByLabel('Confirm new password').fill('An0ther$Passw0rd');
    await page.getByRole('button', { name: 'Reset password' }).click();
    await expect(page.getByText(/invalid or has expired/)).toBeVisible();

    await login(page, EMAIL, NEW_PASSWORD);
    await expect(page.getByText('Incorrect email or password.')).toBeVisible();
    await login(page, EMAIL, RESET_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard$/);
    await logoutViaMenu(page);
  });

  await test.step('12. unauthorized access is blocked', async () => {
    for (const path of ['/dashboard', '/profile', '/profile/edit', '/profile/avatar', '/profile/password']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
    }
    const me = await request.get('/api/v1/users/me');
    expect(me.status()).toBe(401);
    const forged = await request.get('/api/v1/users/me', { headers: { Authorization: 'Bearer forged.token.value' } });
    expect(forged.status()).toBe(401);
    const refresh = await request.post('/api/v1/auth/refresh', { headers: { 'X-Tripzy-Client': 'web' } });
    expect(refresh.status()).toBe(401);
  });
});

test('email change requires confirming the new address', async ({ page }) => {
  const email = `casey.e2e.${Date.now()}@example.com`;
  const newEmail = `casey.new.${Date.now()}@example.com`;
  await page.goto('/register');
  await page.getByLabel('Full name').fill('Casey Lee');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Confirm password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.goto(await waitForLink({ to: email, subject: 'verify', path: '/verify-email' }));
  await expect(page.getByRole('heading', { name: "You're verified!" })).toBeVisible();
  await login(page, email, PASSWORD);
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto('/profile/edit');
  await page.getByLabel('New email address').fill(newEmail);
  await page.getByLabel('Current password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Send confirmation link' }).click();
  await expect(page.getByText('Confirm your new email')).toBeVisible();

  await page.goto(await waitForLink({ to: newEmail, subject: 'new tripzy email', path: '/verify-email' }));
  await expect(page.getByRole('heading', { name: 'New email confirmed' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to my profile' }).click();
  await expect(page.getByText(newEmail).first()).toBeVisible();
});
