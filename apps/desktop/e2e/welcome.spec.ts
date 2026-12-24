import { test, expect } from '@playwright/test';
import { ElectronApplication, Page } from 'playwright';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { closeElectronApp, launchElectronApp } from './helpers/test-launcher';
import { cleanupTestGitRepo, createTestGitRepo } from './helpers/test-git-repo';

test.describe('Starting page', () => {
  let app: ElectronApplication;
  let page: Page;
  let repoPath: string;
  let home: string;

  const launch = async () => {
    app = await launchElectronApp({
      args: [`--user-data-dir=${path.join(home, 'user-data')}`],
      env: { HOME: home, SHELL: '/bin/bash' }
    });
    page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
  };

  const openFolder = async (folder: string) => {
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filePath] });
    }, folder);
    await page.getByRole('button', { name: 'Open Project Folder' }).click();
  };

  test.beforeEach(async () => {
    ({ repoPath } = createTestGitRepo({ nameSuffix: 'welcome' }));
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-welcome-'));
    for (const file of ['.bash_profile', '.bashrc']) {
      fs.writeFileSync(path.join(home, file), `PATH="${__dirname}/fixtures/bin:$PATH"\n`);
    }
    await launch();
  });

  test.afterEach(async () => {
    await closeElectronApp(app);
    cleanupTestGitRepo(repoPath);
    fs.rmSync(home, { recursive: true, force: true });
  });

  test('goes from connecting an agent to its first task', async () => {
    test.setTimeout(90000);
    await page.evaluate(() => window.electronAPI.appSettings.update({ hasSeenOnboarding: false }));
    await page.reload();

    await expect(page.getByRole('switch', { name: /Claude Code/ })).toBeChecked();
    await page.getByRole('button', { name: 'Connect' }).click();
    await openFolder(repoPath);
    await page.getByLabel('First task').fill('write the docs');
    await page.getByRole('button', { name: 'Start task' }).click();

    await expect(page.getByTestId('welcome')).toBeHidden();
    await expect(
      page.getByRole('region', { name: 'Needs you' }).getByText('write the docs').first()
    ).toBeVisible({ timeout: 20000 });
    const settings = fs.readFileSync(path.join(home, '.claude/settings.json'), 'utf8');
    expect(settings).toContain('hooks');

    await page.reload();
    await expect(page.getByTestId('tasks-button')).toBeVisible();
    await expect(page.getByTestId('welcome')).toBeHidden();
  });

  test('explains why a folder cannot be opened, and leaves no tab behind', async () => {
    const notes = path.join(home, 'notes');
    fs.mkdirSync(notes);
    await openFolder(notes);
    await expect(page.getByRole('alert')).toHaveText('Could not open notes: Not a git repository');
    await expect(page.getByRole('tab')).toHaveCount(0);

    await openFolder(repoPath);
    await expect(page.getByRole('tab', { name: path.basename(repoPath) })).toBeVisible();
  });

  test('reopens projects after a restart', async () => {
    test.setTimeout(90000);
    const tab = () => page.getByRole('tab', { name: path.basename(repoPath) });
    await openFolder(repoPath);
    await expect(tab()).toHaveAttribute('data-state', 'active');

    await closeElectronApp(app);
    await launch();
    await expect(tab()).toHaveAttribute('data-state', 'active');
  });
});
