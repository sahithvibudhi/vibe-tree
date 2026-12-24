import { expect, test } from '@playwright/test';

const PROJECTS = ['billing-service', 'mobile-app', 'design-system', 'infrastructure'];

test('project tabs scroll on a phone and leave the add button in reach', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const addProject = page.getByRole('button', { name: 'Add project' });

  for (const name of PROJECTS) {
    await addProject.click();
    await page.getByPlaceholder('/path/to/your/project').fill(`/code/${name}`);
    await page.locator('button[type="submit"]').click();
    await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 0.95 });
  }

  await expect(addProject).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Toggle theme' })).toBeInViewport({ ratio: 1 });
});
