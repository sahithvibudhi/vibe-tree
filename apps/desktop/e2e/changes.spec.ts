import { test, expect } from '@playwright/test';
import { ElectronApplication, Page } from 'playwright';
import fs from 'fs';
import path from 'path';
import { closeElectronApp, launchElectronApp } from './helpers/test-launcher';
import { cleanupTestGitRepo, createTestGitRepo } from './helpers/test-git-repo';

test.describe('Changes', () => {
  let app: ElectronApplication;
  let page: Page;
  let repoPath: string;
  let worktreePath: string;

  test.beforeEach(async () => {
    const repo = createTestGitRepo({
      nameSuffix: 'changes',
      createWorktree: true,
      worktreeBranch: 'edit-readme'
    });
    repoPath = repo.repoPath;
    worktreePath = repo.worktreePath!;
    fs.writeFileSync(path.join(worktreePath, 'README.md'), '# Edited title\n');
    fs.writeFileSync(path.join(worktreePath, 'notes.txt'), 'a new note\n');

    app = await launchElectronApp();
    page = await app.firstWindow();
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, repoPath);
    await page.getByRole('button', { name: 'Open Project Folder' }).click();
    await page.locator('button[data-worktree-branch="edit-readme"]').click();
  });

  test.afterEach(async () => {
    await closeElectronApp(app);
    cleanupTestGitRepo(repoPath, worktreePath);
  });

  test('lists every changed file and shows its diff', async () => {
    await page.getByRole('button', { name: 'Changes', exact: true }).click();
    const changes = page.getByTestId('changes');
    await expect(changes.getByText('2 files')).toBeVisible();
    await expect(changes).toContainText('a new note');

    await changes.getByRole('button', { name: /^README\.md/ }).click();
    await expect(changes).toContainText('Edited title');

    await page.getByLabel('Show').selectOption('Staged');
    await expect(changes.getByText('No staged changes')).toBeVisible();

    await page.getByRole('button', { name: 'Terminal', exact: true }).click();
    await expect(page.locator('.xterm-rows').first()).toBeVisible();
    await expect(page.getByLabel('Show')).toHaveCount(0);
  });
});
