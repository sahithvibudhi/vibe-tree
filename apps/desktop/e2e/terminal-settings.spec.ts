import { test, expect } from '@playwright/test';
import { ElectronApplication, Page } from 'playwright';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { closeElectronApp, launchElectronApp } from './helpers/test-launcher';

test.describe('Terminal settings', () => {
  let app: ElectronApplication;
  let page: Page;
  let userData: string;

  test.beforeEach(async () => {
    userData = fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-terminal-settings-'));
    app = await launchElectronApp({ args: [`--user-data-dir=${userData}`] });
    page = await app.firstWindow();
  });

  test.afterEach(async () => {
    await closeElectronApp(app);
    fs.rmSync(userData, { recursive: true, force: true });
  });

  test('saves changes, shows them again and goes back to the defaults', async () => {
    await expect(page.getByRole('heading', { name: 'Open a project' })).toBeVisible();
    await app.evaluate(({ Menu }) => {
      const view = Menu.getApplicationMenu()?.items.find(({ label }) => label === 'View');
      view?.submenu?.items.find(({ label }) => label === 'Terminal Settings...')?.click();
    });

    const font = page.getByLabel('Font', { exact: true });
    const cursor = page.getByRole('switch', { name: 'Blinking cursor' });
    await font.selectOption('"Cascadia Code", Menlo, Monaco, monospace');
    await page.getByLabel('Font size').fill('16');
    await page.getByLabel('Scrollback').fill('5000');
    await page.getByLabel('Tab width').fill('2');
    await cursor.click();
    await expect(cursor).not.toBeChecked();

    const saved = () =>
      JSON.parse(fs.readFileSync(path.join(userData, 'terminal-settings.json'), 'utf8'));
    await expect.poll(saved).toMatchObject({
      fontFamily: '"Cascadia Code", Menlo, Monaco, monospace',
      fontSize: 16,
      scrollback: 5000,
      tabStopWidth: 2,
      cursorBlink: false
    });

    await page.getByRole('button', { name: 'About' }).click();
    await page.getByRole('button', { name: 'Terminal' }).click();
    await expect(page.getByLabel('Font size')).toHaveValue('16');

    await page.getByRole('button', { name: 'Reset to defaults' }).click();
    await expect(font).toHaveValue('Menlo, Monaco, "Courier New", monospace');
    await expect(page.getByLabel('Font size')).toHaveValue('14');
    await expect(cursor).toBeChecked();
  });
});
