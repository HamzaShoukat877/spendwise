import { expect, test, type Page } from '@playwright/test';

const PASSWORD = 'spendwise-demo-2026';

async function signIn(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Work email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/acme$/);
}

test('a member files an expense and a manager approves it', async ({ browser }) => {
  const merchant = `Train ticket ${Date.now()}`;

  const member = await browser.newPage();
  await signIn(member, 'member@acme.test');
  await member.goto('/acme/expenses?new=1');
  await member.getByLabel('Merchant').fill(merchant);
  await member.getByLabel('Category').selectOption({ label: 'Meals' });
  await member.getByLabel(/Amount/).fill('24.90');
  await member.getByRole('button', { name: 'Save draft' }).click();
  await expect(member.getByRole('heading', { name: merchant })).toBeVisible();
  await member.getByRole('button', { name: 'Submit' }).click();
  await expect(member.getByText('Submitted', { exact: true })).toBeVisible();

  const manager = await browser.newPage();
  await signIn(manager, 'manager@acme.test');
  await manager.goto('/acme/approvals');
  const row = manager.getByRole('row', { name: new RegExp(merchant) });
  await row.getByRole('button', { name: 'Approve' }).click();
  await expect(row).toHaveCount(0);
  await expect(manager.getByText('Expense approved')).toBeVisible(); // success toast

  await member.reload();
  await expect(member.getByText('Approved', { exact: true })).toBeVisible();
});

test('a member cannot see the approvals page in navigation', async ({ page }) => {
  await signIn(page, 'member@acme.test');
  await expect(page.getByRole('link', { name: 'Approvals' })).toHaveCount(0);
});

test('a wrong password shows a plain-English toast, not a raw error', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Work email').fill('member@acme.test');
  await page.getByLabel('Password').fill('not-the-password-1');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Email or password is incorrect')).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});
