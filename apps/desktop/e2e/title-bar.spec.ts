import { test, expect } from '@playwright/test';
import { ElectronApplication, Page } from 'playwright';
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { closeElectronApp, launchElectronApp } from './helpers/test-launcher';

const PROJECTS = ['acme-web', 'billing-service', 'mobile-app', 'design-system', 'infrastructure'];

test.describe('Title bar', () => {
  let app: ElectronApplication;
  let page: Page;
  let code: string;

  test.beforeEach(async () => {
    code = fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-title-bar-'));
    for (const name of PROJECTS) execFileSync('git', ['init', '-q', path.join(code, name)]);
    app = await launchElectronApp();
    page = await app.firstWindow();
  });

  test.afterEach(async () => {
    await closeElectronApp(app);
    fs.rmSync(code, { recursive: true, force: true });
  });

  const gapToWindowControls = () =>
    page.getByRole('button', { name: 'Settings', exact: true }).evaluate((button) => {
      const probe = document.createElement('div');
      probe.style.cssText =
        'position:fixed;left:env(titlebar-area-x, 0px);width:env(titlebar-area-width, 100vw)';
      document.body.append(probe);
      const gap = probe.getBoundingClientRect().right - button.getBoundingClientRect().right;
      probe.remove();
      return Math.round(gap);
    });

  test('keeps settings and the theme switch at the top right, whatever is open', async () => {
    await expect.poll(gapToWindowControls).toBe(8);

    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setContentSize(800, 600)
    );
    for (const name of PROJECTS) {
      await app.evaluate(
        ({ BrowserWindow }, folder) => {
          BrowserWindow.getAllWindows()[0].webContents.send('project:open', folder);
        },
        path.join(code, name)
      );
      await expect(page.getByRole('tab', { name })).toBeVisible();
    }

    await expect(page.getByRole('tab', { selected: true })).toBeInViewport({ ratio: 0.95 });
    await expect(page.getByRole('button', { name: 'Add project' })).toBeInViewport({ ratio: 1 });
    await expect.poll(gapToWindowControls).toBe(8);

    await expect(page.getByTitle('Toggle theme')).toBeInViewport({ ratio: 1 });
    const root = page.locator('html');
    const wasDark = await root.evaluate((html) => html.classList.contains('dark'));
    await page.getByTitle('Toggle theme').click();
    await expect
      .poll(() => root.evaluate((html) => html.classList.contains('dark')))
      .toBe(!wasDark);
  });
});
