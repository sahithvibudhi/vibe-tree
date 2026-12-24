import { test, expect } from '@playwright/test';
import { ElectronApplication, Page } from 'playwright';
import { closeElectronApp, launchElectronApp } from './helpers/test-launcher';

test.describe('Settings', () => {
  let app: ElectronApplication;
  let page: Page;

  test.beforeEach(async () => {
    app = await launchElectronApp();
    page = await app.firstWindow();
    await expect(page.getByRole('heading', { name: 'Open a project' })).toBeVisible();
  });

  test.afterEach(async () => {
    await closeElectronApp(app);
  });

  test('open from the title bar and close to what was there', async () => {
    const gear = page.getByRole('button', { name: 'Settings', exact: true });
    await gear.click();
    await expect(page.getByRole('heading', { name: 'General' })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Share anonymous usage' })).toBeVisible();

    await page.getByRole('button', { name: 'Dark', exact: true }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.getByRole('button', { name: 'System', exact: true }).click();

    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Open a project' })).toBeVisible();
  });
});
