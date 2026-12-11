import { expect, test } from '@playwright/test';

// Requires running API (with seeded/test users) and Web server.
// Run with: pnpm --filter @property-ops/web test:e2e
test.describe('Maintenance ticket flow & second-session sync', () => {
  test.skip(
    !process.env.E2E_TENANT_EMAIL || !process.env.E2E_MANAGER_EMAIL || !process.env.E2E_STAFF_EMAIL,
    'Set E2E_TENANT_EMAIL, E2E_MANAGER_EMAIL, and E2E_STAFF_EMAIL to run live E2E flow',
  );

  test('tenant creates ticket -> manager assigns -> staff completes -> tenant sees update within 30s', async ({
    browser,
  }) => {
    const tenantCtx = await browser.newContext({ viewport: { width: 360, height: 740 } });
    const managerCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const staffCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    const tenantPage = await tenantCtx.newPage();
    const managerPage = await managerCtx.newPage();
    const staffPage = await staffCtx.newPage();

    const uniqueTitle = `E2E Leak ${Date.now()}`;

    // Tenant signs in & creates ticket
    await tenantPage.goto('/login');
    await tenantPage.getByLabel('Email').fill(process.env.E2E_TENANT_EMAIL!);
    await tenantPage.getByLabel('Password').fill(process.env.E2E_PASSWORD ?? 'ChangeMe123!');
    await tenantPage.getByRole('button', { name: 'Sign in' }).click();
    await tenantPage.goto('/maintenance');
    await tenantPage.getByRole('button', { name: 'New Request' }).click();
    await tenantPage.getByLabel('Title').fill(uniqueTitle);
    await tenantPage.getByLabel('Description').fill('Water leak under sink during E2E test.');
    await tenantPage.getByRole('button', { name: 'Submit Ticket' }).click();
    await expect(tenantPage.getByText(uniqueTitle)).toBeVisible();

    // Manager assigns ticket
    await managerPage.goto('/login');
    await managerPage.getByLabel('Email').fill(process.env.E2E_MANAGER_EMAIL!);
    await managerPage.getByLabel('Password').fill(process.env.E2E_PASSWORD ?? 'ChangeMe123!');
    await managerPage.getByRole('button', { name: 'Sign in' }).click();
    await managerPage.goto('/maintenance');
    await managerPage.getByText(uniqueTitle).click();
    await managerPage.getByLabel('Select staff member').selectOption({ index: 1 });
    await managerPage.getByRole('button', { name: 'Assign' }).click();

    // Staff completes ticket
    await staffPage.goto('/login');
    await staffPage.getByLabel('Email').fill(process.env.E2E_STAFF_EMAIL!);
    await staffPage.getByLabel('Password').fill(process.env.E2E_PASSWORD ?? 'ChangeMe123!');
    await staffPage.getByRole('button', { name: 'Sign in' }).click();
    await staffPage.goto('/maintenance');
    await staffPage.getByText(uniqueTitle).click();
    await staffPage.getByRole('button', { name: 'Mark In Progress' }).click();
    await staffPage.getByRole('button', { name: 'Mark Completed' }).click();

    // Tenant sees Completed status via 20s polling within 30s
    await expect(tenantPage.getByText('Completed')).toBeVisible({ timeout: 30_000 });

    await tenantCtx.close();
    await managerCtx.close();
    await staffCtx.close();
  });
});
