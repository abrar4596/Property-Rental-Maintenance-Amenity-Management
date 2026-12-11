import { expect, test } from '@playwright/test';

test('renders foundation shell without horizontal overflow', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Property Ops')).toBeVisible();
  await expect(page.getByText('Maintenance')).toBeVisible();
  await expect(page.getByText('Amenities')).toBeVisible();
  await expect(page.getByText('Dashboard')).toBeVisible();

  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasOverflow).toBe(false);
});
