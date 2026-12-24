import { test, expect } from '@playwright/test';
import { ElectronApplication, Page } from 'playwright';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { closeElectronApp, launchElectronApp } from './helpers/test-launcher';
import { cleanupTestGitRepo, createTestGitRepo } from './helpers/test-git-repo';

test.describe('Onboarding', () => {
  let app: ElectronApplication;
  let page: Page;
  let repoPath: string;
  let home: string;

  test.beforeEach(async () => {
    ({ repoPath } = createTestGitRepo({ nameSuffix: 'onboarding' }));
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-onboarding-'));
    for (const file of ['.bash_profile', '.bashrc']) {
      fs.writeFileSync(path.join(home, file), `PATH="${__dirname}/fixtures/bin:$PATH"\n`);
    }
    app = await launchElectronApp({
      args: [`--user-data-dir=${path.join(home, 'user-data')}`],
      env: { HOME: home, SHELL: '/bin/bash' }
    });
    page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, repoPath);
    await page.evaluate(() => window.electronAPI.appSettings.update({ hasSeenOnboarding: false }));
    await page.reload();
  });

  test.afterEach(async () => {
    await closeElectronApp(app);
    cleanupTestGitRepo(repoPath);
    fs.rmSync(home, { recursive: true, force: true });
  });

  test('goes from connecting an agent to its first task', async () => {
    test.setTimeout(90000);
    await expect(page.getByRole('switch', { name: /Claude Code/ })).toBeChecked();
    await page.getByRole('button', { name: 'Connect' }).click();
    await page.getByRole('button', { name: 'Choose a folder' }).click();
    await page.getByLabel('First task').fill('write the docs');
    await page.getByRole('button', { name: 'Start task' }).click();

    await expect(page.getByTestId('onboarding-dialog')).toBeHidden();
    await expect(
      page.getByRole('region', { name: 'Needs you' }).getByText('write the docs').first()
    ).toBeVisible({ timeout: 20000 });
    const settings = fs.readFileSync(path.join(home, '.claude/settings.json'), 'utf8');
    expect(settings).toContain('hooks');

    await page.reload();
    await expect(page.getByTestId('tasks-button')).toBeVisible();
    await expect(page.getByTestId('onboarding-dialog')).toBeHidden();
  });
});
