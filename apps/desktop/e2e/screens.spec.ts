import { test, expect } from '@playwright/test';
import { ElectronApplication, Page } from 'playwright';
import { closeElectronApp, launchElectronApp } from './helpers/test-launcher';
import { createTestGitRepo, cleanupTestGitRepo } from './helpers/test-git-repo';

test.describe('Home, Board and Worktrees', () => {
  let electronApp: ElectronApplication;
  let page: Page;
  let repoPath: string;

  test.beforeEach(async () => {
    ({ repoPath } = createTestGitRepo({ nameSuffix: 'screens' }));
    electronApp = await launchElectronApp();
    page = await electronApp.firstWindow();
    await page.waitForLoadState('domcontentloaded');
  });

  test.afterEach(async () => {
    await closeElectronApp(electronApp);
    cleanupTestGitRepo(repoPath);
  });

  const showScreen = (name: string) =>
    page
      .getByRole('navigation', { name: 'Screens' })
      .getByRole('button', { name, exact: true })
      .click();

  test('starts on Worktrees and lists known agents on Home', async () => {
    await expect(page.getByRole('heading', { name: 'Open a project' })).toBeVisible();

    await showScreen('Home');

    await expect(page.getByTestId('home-screen').getByRole('listitem')).toHaveCount(4);
    await expect(page.getByRole('heading', { name: 'Open a project' })).toBeHidden();
  });

  test('keeps the terminal running while another screen is open', async () => {
    await page.evaluate((path) => window.electronAPI.project.openPath(path), repoPath);
    await page.locator('button[data-worktree-branch="main"]').click();
    const terminal = page.locator('.xterm-screen').first();
    await terminal.click();
    await page.keyboard.type('sleep 2; echo finished-$[40+2]');
    await page.keyboard.press('Enter');

    await showScreen('Board');
    await expect(terminal).toBeHidden();
    await page.getByTestId('board-screen').getByRole('button', { name: /main/ }).click();

    await expect(terminal).toBeVisible();
    await expect(terminal).toContainText('finished-42');
  });

  test('returns to Worktrees when a project is opened', async () => {
    await showScreen('Home');

    await page.evaluate((path) => window.electronAPI.project.openPath(path), repoPath);

    await expect(page.locator('button[data-worktree-branch="main"]')).toBeVisible();
  });
});
