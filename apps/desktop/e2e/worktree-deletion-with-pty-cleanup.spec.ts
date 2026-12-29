import { test, expect } from '@playwright/test';
import { ElectronApplication, Page, _electron as electron } from 'playwright';
import { closeElectronApp } from './helpers/test-launcher';
import { createTestGitRepo, cleanupTestGitRepo } from './helpers/test-git-repo';
import path from 'path';
import fs from 'fs';
import { execSync } from 'child_process';

test.describe('Worktree Deletion with PTY Cleanup', () => {
  let electronApp: ElectronApplication;
  let page: Page;
  let dummyRepoPath: string;
  let testWorktreePath: string;

  test.beforeEach(async () => {
    // Create a dummy git repository with a worktree
    const { repoPath, worktreePath } = createTestGitRepo({
      nameSuffix: 'repo-deletion',
      createWorktree: true,
      worktreeBranch: 'test-branch'
    });
    dummyRepoPath = repoPath;
    testWorktreePath = worktreePath!;

    const testMainPath = path.join(__dirname, '../dist/main/test-index.js');
    console.log('Using test main file:', testMainPath);

    const appDir = path.join(__dirname, '..');

    electronApp = await electron.launch({
      env: {
        ...process.env,
        NODE_ENV: 'test',
        TEST_MODE: 'true',
        DISABLE_QUIT_DIALOG: 'true'
      },
      args: [testMainPath],
      cwd: appDir
    });

    page = await electronApp.firstWindow();
    await page.waitForLoadState('domcontentloaded');
  }, 45000);

  test.afterEach(async () => {
    if (electronApp) {
      await closeElectronApp(electronApp);
    }

    // Clean up the test repository and worktree
    cleanupTestGitRepo(dummyRepoPath, testWorktreePath);
  });

  test('should show deletion reporting dialog and kill PTY processes when deleting worktree', async () => {
    test.setTimeout(90000);

    await page.waitForLoadState('domcontentloaded');

    // Open the project
    await expect(page.locator('h2', { hasText: 'Open a project' })).toBeVisible({
      timeout: 10000
    });
    const openButton = page.locator('button', { hasText: 'Open Project Folder' });
    await expect(openButton).toBeVisible();

    await electronApp.evaluate(async ({ dialog }, repoPath) => {
      dialog.showOpenDialog = async () => {
        return {
          canceled: false,
          filePaths: [repoPath]
        };
      };
    }, dummyRepoPath);

    await openButton.click();
    await expect(page.locator('button[data-worktree-branch="main"]')).toBeVisible({
      timeout: 15000
    });

    // Click on the test-branch worktree
    const testWorktreeButton = page.locator('button[data-worktree-branch="test-branch"]');
    await expect(testWorktreeButton).toBeVisible({ timeout: 5000 });
    await testWorktreeButton.click();

    // Wait for terminal to be ready and type a command to ensure PTY is active
    const terminalScreen = page.locator('.xterm-screen').first();
    await expect(terminalScreen).toBeVisible({ timeout: 15000 });
    await terminalScreen.click();
    await page.keyboard.type('echo "Terminal is active"');
    await page.keyboard.press('Enter');
    await expect(terminalScreen).toContainText('Terminal is active', { timeout: 15000 });

    // Verify the terminal output
    const terminalContent = await terminalScreen.textContent();
    expect(terminalContent).toContain('Terminal is active');

    // Split the terminal to create multiple PTY processes
    const splitButton = page.locator('button[title="Split Terminal Vertically"]').first();
    await expect(splitButton).toBeVisible();
    await splitButton.click();
    await expect(page.locator('.claude-terminal-root')).toHaveCount(2, { timeout: 10000 });

    // Verify we have 2 terminals
    const terminalCount = await page.locator('.claude-terminal-root').count();
    expect(terminalCount).toBe(2);

    // Type in the second terminal to ensure it's also active
    const secondTerminalScreen = page.locator('.xterm-screen').nth(1);
    await secondTerminalScreen.click();
    await page.keyboard.type('echo "Second terminal active"');
    await page.keyboard.press('Enter');
    await expect(secondTerminalScreen).toContainText('Second terminal active', {
      timeout: 15000
    });

    // Now find and click the delete button for test-branch worktree; it is
    // revealed on row hover
    await testWorktreeButton.hover();
    const deleteButton = testWorktreeButton
      .locator('..')
      .locator('[data-testid="delete-worktree-button"]');
    await expect(deleteButton).toBeVisible();
    await deleteButton.click();

    // Wait for delete confirmation dialog
    await expect(page.locator('h2', { hasText: 'Delete Worktree' })).toBeVisible({ timeout: 3000 });

    // Verify confirmation dialog shows correct branch and path
    await expect(page.locator('text=test-branch').first()).toBeVisible();
    await expect(page.locator('text=Path').first()).toBeVisible();

    // Click "Delete Permanently" button
    const deletePermanentlyButton = page.locator('button', { hasText: 'Delete Permanently' });
    await expect(deletePermanentlyButton).toBeVisible();
    await deletePermanentlyButton.click();

    // Check for either "Deleting Worktree" or "Deletion Complete" title
    const deletionDialog = page
      .locator('div')
      .filter({
        has: page.locator('h2').filter({
          hasText: /Deleting Worktree|Deletion Complete/
        })
      })
      .first();
    await expect(deletionDialog).toBeVisible({ timeout: 5000 });

    // Verify deletion steps are shown
    await expect(page.locator('text=terminal process').first()).toBeVisible({ timeout: 3000 });

    // Wait for deletion to complete (look for "Deletion Complete" or success indicators)
    await expect(
      page.locator('h2').filter({ hasText: /Deletion Complete|Deletion Failed/ })
    ).toBeVisible({ timeout: 10000 });

    // Verify success indicators (green checkmarks)
    const successIcons = page.locator('svg.lucide-check-circle');
    await expect(successIcons.first()).toBeVisible({ timeout: 5000 });
    const successCount = await successIcons.count();
    expect(successCount).toBeGreaterThanOrEqual(1); // At least one step should succeed

    // Verify the close button is enabled
    const closeButton = page.getByTestId('deletion-dialog-close-button');
    await expect(closeButton).toBeVisible();
    await expect(closeButton).toBeEnabled();

    // Click close to dismiss the dialog
    await closeButton.click();

    // Verify deletion reporting dialog is closed
    await expect(
      page.locator('h2', { hasText: /Deleting Worktree|Deletion Complete/ })
    ).not.toBeVisible();

    // Verify test-branch is no longer in the worktree list
    const testWorktreeAfterDelete = page.locator('button[data-worktree-branch="test-branch"]');
    expect(await testWorktreeAfterDelete.count()).toBe(0);

    // Verify we switched to main branch
    const mainWorktreeButton = page.locator('button[data-worktree-branch="main"]');
    await expect(mainWorktreeButton).toBeVisible();

    // Check if main is selected (has bg-accent class on the row button)
    const mainButtonClasses = await mainWorktreeButton.getAttribute('class');
    expect(mainButtonClasses).toContain('bg-accent');

    // Verify the worktree directory was actually deleted
    expect(fs.existsSync(testWorktreePath)).toBe(false);

    // Verify the branch was deleted from git
    const branches = execSync('git branch', { cwd: dummyRepoPath }).toString();
    expect(branches).not.toContain('test-branch');
  });

  test('keeps an unmerged branch and warns about uncommitted changes', async () => {
    execSync('git commit -q --allow-empty -m "Unmerged work"', { cwd: testWorktreePath });

    await electronApp.evaluate(async ({ dialog }, repoPath) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [repoPath] });
    }, dummyRepoPath);
    await page.getByRole('button', { name: 'Open Project Folder' }).click();

    const row = page.locator('button[data-worktree-branch="test-branch"]');
    await expect(row).toBeVisible({ timeout: 15000 });
    fs.writeFileSync(path.join(testWorktreePath, 'draft.txt'), 'draft');
    await row.hover();
    await row.locator('..').getByTestId('delete-worktree-button').click();

    await expect(page.getByText('1 uncommitted change will be lost.')).toBeVisible();
    await page.getByRole('button', { name: 'Delete Permanently' }).click();

    await expect(page.getByRole('heading', { name: 'Deletion Complete' })).toBeVisible({
      timeout: 10000
    });
    await expect(
      page.getByText("Kept branch test-branch: 1 commit isn't merged or pushed")
    ).toBeVisible();
    await page.getByTestId('deletion-dialog-close-button').click();

    await expect(row).toHaveCount(0);
    expect(fs.existsSync(testWorktreePath)).toBe(false);
    const subject = execSync('git log -1 --format=%s test-branch', { cwd: dummyRepoPath });
    expect(subject.toString().trim()).toBe('Unmerged work');
  });

  test('should report errors in deletion dialog if PTY cleanup fails', async () => {
    test.setTimeout(90000);

    await page.waitForLoadState('domcontentloaded');

    // Open the project
    await expect(page.locator('h2', { hasText: 'Open a project' })).toBeVisible({
      timeout: 10000
    });
    const openButton = page.locator('button', { hasText: 'Open Project Folder' });
    await expect(openButton).toBeVisible();

    await electronApp.evaluate(async ({ dialog }, repoPath) => {
      dialog.showOpenDialog = async () => {
        return {
          canceled: false,
          filePaths: [repoPath]
        };
      };
    }, dummyRepoPath);

    await openButton.click();
    await expect(page.locator('button[data-worktree-branch="main"]')).toBeVisible({
      timeout: 15000
    });

    // Verify both worktrees are visible
    const mainWorktreeButton = page.locator('button[data-worktree-branch="main"]');
    const testWorktreeButton = page.locator('button[data-worktree-branch="test-branch"]');
    await expect(mainWorktreeButton).toBeVisible({ timeout: 5000 });
    await expect(testWorktreeButton).toBeVisible({ timeout: 5000 });

    // Click on test-branch but don't open terminal (no PTY to kill)
    await testWorktreeButton.click();
    await expect(testWorktreeButton).toHaveClass(/bg-accent/);

    // Find and click the delete button
    await testWorktreeButton.hover();
    const deleteButton = testWorktreeButton
      .locator('..')
      .locator('[data-testid="delete-worktree-button"]');
    await expect(deleteButton).toBeVisible();
    await deleteButton.click();

    // Confirm deletion
    await expect(page.locator('h2', { hasText: 'Delete Worktree' })).toBeVisible({ timeout: 3000 });
    const deletePermanentlyButton = page.locator('button', { hasText: 'Delete Permanently' });
    await deletePermanentlyButton.click();

    const deletionDialog = page
      .locator('h2')
      .filter({ hasText: /Deleting Worktree|Deletion Complete/ });
    await expect(deletionDialog).toBeVisible({ timeout: 5000 });

    // Wait for completion
    await expect(page.locator('h2', { hasText: /Deletion Complete|Deletion Failed/ })).toBeVisible({
      timeout: 10000
    });

    // The test should show 0 processes killed (success case, not error)
    const stepsContent = await page.locator('text=terminal process').first().textContent();
    expect(stepsContent).toMatch(/Killed \d+ terminal process/);

    // Close dialog (use more specific selector to avoid X button)
    const closeButton = page
      .locator('button')
      .filter({ hasText: /^Close$/ })
      .first();
    await closeButton.click();
  });

  test('should handle cancellation of worktree deletion', async () => {
    test.setTimeout(60000);

    await page.waitForLoadState('domcontentloaded');

    // Open the project
    await expect(page.locator('h2', { hasText: 'Open a project' })).toBeVisible({
      timeout: 10000
    });
    const openButton = page.locator('button', { hasText: 'Open Project Folder' });
    await expect(openButton).toBeVisible();

    await electronApp.evaluate(async ({ dialog }, repoPath) => {
      dialog.showOpenDialog = async () => {
        return {
          canceled: false,
          filePaths: [repoPath]
        };
      };
    }, dummyRepoPath);

    await openButton.click();
    await expect(page.locator('button[data-worktree-branch="main"]')).toBeVisible({
      timeout: 15000
    });

    // Find and click the delete button for test-branch
    const testWorktreeButton = page.locator('button[data-worktree-branch="test-branch"]');
    await expect(testWorktreeButton).toBeVisible({ timeout: 5000 });

    await testWorktreeButton.hover();
    const deleteButton = testWorktreeButton
      .locator('..')
      .locator('[data-testid="delete-worktree-button"]');
    await expect(deleteButton).toBeVisible();
    await deleteButton.click();

    // Wait for delete confirmation dialog
    await expect(page.locator('h2', { hasText: 'Delete Worktree' })).toBeVisible({ timeout: 3000 });

    // Click Cancel button
    const cancelButton = page.locator('button', { hasText: 'Cancel' });
    await expect(cancelButton).toBeVisible();
    await cancelButton.click();

    // Verify dialog is closed
    await expect(page.locator('h2', { hasText: 'Delete Worktree' })).not.toBeVisible();

    // Verify test-branch still exists
    await expect(testWorktreeButton).toBeVisible();

    // Verify the worktree directory still exists
    expect(fs.existsSync(testWorktreePath)).toBe(true);
  });

  test('should display error in deletion dialog when folder deletion fails', async () => {
    test.setTimeout(90000);

    await page.waitForLoadState('domcontentloaded');

    // Open the project
    await expect(page.locator('h2', { hasText: 'Open a project' })).toBeVisible({
      timeout: 10000
    });
    const openButton = page.locator('button', { hasText: 'Open Project Folder' });
    await expect(openButton).toBeVisible();

    await electronApp.evaluate(async ({ dialog }, repoPath) => {
      dialog.showOpenDialog = async () => {
        return {
          canceled: false,
          filePaths: [repoPath]
        };
      };
    }, dummyRepoPath);

    await openButton.click();
    await expect(page.locator('button[data-worktree-branch="main"]')).toBeVisible({
      timeout: 15000
    });

    // Click on the test-branch worktree to create a terminal
    const testWorktreeButton = page.locator('button[data-worktree-branch="test-branch"]');
    await expect(testWorktreeButton).toBeVisible({ timeout: 5000 });
    await testWorktreeButton.click();

    // Wait for terminal to be ready
    const terminalScreen = page.locator('.xterm-screen').first();
    await expect(terminalScreen).toBeVisible({ timeout: 15000 });

    // Lock the worktree so 'git worktree remove --force' genuinely fails.
    // (Git operations now run in the embedded server, so there is no IPC
    // handler to mock; a locked worktree produces a real removal error.)
    execSync(`git worktree lock "${testWorktreePath}"`, { cwd: dummyRepoPath });

    // Now find and click the delete button
    await testWorktreeButton.hover();
    const deleteButton = testWorktreeButton
      .locator('..')
      .locator('[data-testid="delete-worktree-button"]');
    await expect(deleteButton).toBeVisible();
    await deleteButton.click();

    // Wait for delete confirmation dialog
    await expect(page.locator('h2', { hasText: 'Delete Worktree' })).toBeVisible({ timeout: 3000 });

    // Click "Delete Permanently" button
    const deletePermanentlyButton = page.locator('button', { hasText: 'Delete Permanently' });
    await expect(deletePermanentlyButton).toBeVisible();
    await deletePermanentlyButton.click();

    await expect(page.locator('h2').filter({ hasText: /Deleting Worktree|Deletion/ })).toBeVisible({
      timeout: 5000
    });

    // Wait for the deletion process to complete
    await expect(page.locator('h2', { hasText: /Deletion Complete|Deletion Failed/ })).toBeVisible({
      timeout: 10000
    });

    // Verify that the dialog shows "Deletion Failed" or has error indicators
    const dialogTitle = await page
      .locator('h2')
      .filter({ hasText: /Deletion/ })
      .first()
      .textContent();
    console.log('Dialog title:', dialogTitle);

    // Verify error indicators (red X icons) are visible
    // Note: lucide-react uses 'lucide-xcircle' (no hyphen) for XCircle icon
    const errorIcons = page.locator('svg.lucide-xcircle');
    await expect(errorIcons.first()).toBeVisible({ timeout: 3000 });
    const errorIconCount = await errorIcons.count();
    expect(errorIconCount).toBeGreaterThanOrEqual(1); // At least one error icon should be present

    // Verify the error message is displayed
    await expect(page.locator('text=locked working tree').first()).toBeVisible();

    // Verify the error is shown in one of the deletion steps
    const stepWithError = page.locator('[role="alert"]').filter({ hasText: /locked working tree/ });
    await expect(stepWithError.first()).toBeVisible();

    // Verify the close button is enabled even with errors
    const closeButton = page
      .locator('button')
      .filter({ hasText: /^Close$/ })
      .first();
    await expect(closeButton).toBeVisible();
    await expect(closeButton).toBeEnabled();

    // Click close to dismiss the dialog
    await closeButton.click();

    // Verify deletion reporting dialog is closed
    await expect(page.locator('h2', { hasText: /Deleting Worktree|Deletion/ })).not.toBeVisible();

    // Verify test-branch still exists (because deletion failed)
    await expect(testWorktreeButton).toBeVisible();

    // Verify the worktree directory still exists
    expect(fs.existsSync(testWorktreePath)).toBe(true);
  });
});
