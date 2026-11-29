import { test, expect, type Page } from '@playwright/test';
import path from 'node:path';

async function login(page: Page, role: 'Admin' | 'User' = 'Admin') {
  await page.goto('/');
  await page.getByRole('button', { name: `Explore as ${role}` }).click();
  await expect(page.getByRole('heading', { name: 'Financial overview.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Revenue & expenses' })).toBeVisible();
}

test('desktop dashboard, theme, search, and deep-link refresh work', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page);
  await expect(page.getByText('Balance sheet reconciles', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'artifacts/dashboard-light.png', fullPage: true });
  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.screenshot({ path: 'artifacts/dashboard-dark.png', fullPage: true });
  await page.getByRole('button', { name: 'Search workspace…' }).click();
  await page.getByRole('textbox', { name: 'Search pages and companies' }).fill('cash flow');
  await page.getByRole('dialog').getByRole('button', { name: 'Cash flow', exact: true }).click();
  await expect(page).toHaveURL('/reports/cash-flow');
  await expect(page.getByRole('heading', { name: 'Cash flow statement' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Cash flow statement' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(errors).toEqual([]);
});

test('every navigation page loads, and reports export', async ({ page }) => {
  await login(page);
  const labels = [
    'Companies & entities',
    'Import center',
    'Chart of accounts',
    'General ledger',
    'Trial balance',
    'Adjustments',
    'Profit & loss',
    'Balance sheet',
    'Cash flow',
    'Combined reports',
    'People & access',
    'Audit history',
    'Workspace settings',
  ];
  for (const label of labels) {
    await page.getByRole('navigation').getByRole('link', { name: label, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${label}.`);
    await expect(page.locator('.notice[role="alert"]')).toHaveCount(0);
  }
  await page
    .getByRole('navigation')
    .getByRole('link', { name: 'Profit & loss', exact: true })
    .click();
  await page.getByText('Export', { exact: true }).click();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download CSV', exact: true }).click();
  expect((await downloaded).suggestedFilename()).toBe('ricoz-pnl-2026-03-31.csv');
});

test('entity onboarding and user profile forms save through the API', async ({ page }) => {
  await login(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Companies & entities' }).click();
  await page.getByRole('button', { name: 'Add entity', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Company / entity name *', { exact: true }).fill('E2E Horizon (Demo)');
  await dialog.getByLabel('Industry', { exact: true }).fill('Technology');
  await dialog.getByRole('button', { name: 'Create entity', exact: true }).click();
  await expect(page.getByRole('button', { name: 'E2E Horizon', exact: true })).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'People & access' }).click();
  await page.getByRole('button', { name: 'Add user profile' }).click();
  await dialog.getByLabel('Full name *', { exact: true }).fill('Demo Teammate');
  await dialog.getByLabel('Email address *', { exact: true }).fill('e2e@example.test');
  await dialog.getByText('E2E Horizon (Demo)', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Create profile', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'Demo Teammate e2e@example.test' })).toBeVisible();
});

test('CSV upload previews, commits, detects duplicates, and rejects unbalanced data', async ({
  page,
}) => {
  await login(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Import center' }).click();
  await page.getByLabel('Import into entity').selectOption('entity-2');
  await page.locator('input[type="file"]').setInputFiles(path.resolve('samples/transactions.csv'));
  await page.getByRole('button', { name: 'Validate & preview' }).click();
  await expect(page.getByText('Validation passed', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm & import' }).click();
  await expect(page.getByText(/Import completed\. The ledger/)).toBeVisible();
  await page.getByRole('button', { name: 'New upload', exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles(path.resolve('samples/transactions.csv'));
  await page.getByRole('button', { name: 'Validate & preview' }).click();
  await expect(page.getByText(/Duplicate journal:/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm & import' })).toHaveCount(0);
  await page.getByRole('button', { name: 'New upload', exact: true }).click();
  await page
    .locator('input[type="file"]')
    .setInputFiles(path.resolve('samples/invalid-transactions.csv'));
  await page.getByRole('button', { name: 'Validate & preview' }).click();
  await expect(page.getByText(/do not equal credits/)).toBeVisible();
});

test('entity and date filters change the reporting view', async ({ page }) => {
  await login(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Companies & entities' }).click();
  await page
    .locator('.entity-card')
    .filter({ has: page.getByRole('button', { name: 'Vertex Digital', exact: true }) })
    .getByRole('button', { name: 'Explore financials' })
    .click();
  await expect(
    page.locator('.metric-card').filter({ hasText: 'Companies' }).locator('.metric-value'),
  ).toHaveText('01');
  await page.locator('.filter-dropdown').nth(1).locator('summary').click();
  await page.getByRole('button', { name: 'Q4 · Jan – Mar 2026' }).click();
  await expect(page.locator('.filter-dropdown').nth(1).locator('summary')).toContainText(
    '1 Jan 2026',
  );
  await expect(page.getByRole('heading', { name: 'Revenue & expenses' })).toBeVisible();
  await page
    .getByRole('navigation')
    .getByRole('link', { name: 'General ledger', exact: true })
    .click();
  await page.getByRole('textbox', { name: 'Search records…' }).fill('DEMO-2-081');
  await expect(page.getByText('2 records', { exact: true })).toBeVisible();
});

test('mobile layout and restricted-user navigation work without page overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, 'User');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
  await page.screenshot({ path: 'artifacts/dashboard-mobile.png', fullPage: true });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(
    page.getByRole('navigation').getByRole('link', { name: 'People & access' }),
  ).toHaveCount(0);
  await page.getByRole('navigation').getByRole('link', { name: 'Companies & entities' }).click();
  await expect(page.getByRole('button', { name: 'Add entity', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Vertex Digital', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ricoz Holdings', exact: true })).toHaveCount(0);
  await page.goto('/users');
  await expect(page.getByRole('heading', { name: 'Administrator access required' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
});
