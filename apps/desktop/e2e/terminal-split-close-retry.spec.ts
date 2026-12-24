import { test, expect } from '@playwright/test';
import { ElectronApplication, Page, _electron as electron } from 'playwright';
import { createTestGitRepo, cleanupTestGitRepo } from './helpers/test-git-repo';
import { closeElectronApp } from './helpers/test-launcher';
import type { ShellSessionManager } from '@vibetree/core';
import path from 'path';
import { execSync } from 'child_process';

/**
 * Helper function to navigate to terminal view for a worktree
 */
async function navigateToWorktree(electronApp: ElectronApplication, page: Page, repoPath: string) {
  // Verify the app launches with project selector
  await expect(page.locator('h2', { hasText: 'Open a project' })).toBeVisible({ timeout: 10000 });

  // Click the "Open Project Folder" button
  const openButton = page.locator('button', { hasText: 'Open Project Folder' });
  await expect(openButton).toBeVisible();

  // Mock the Electron dialog to return our dummy repository path
  await electronApp.evaluate(async ({ dialog }, repoPath) => {
    dialog.showOpenDialog = async () => {
      return {
        canceled: false,
        filePaths: [repoPath]
      };
    };
  }, repoPath);

  // Click the open button which will trigger the mocked dialog
  await openButton.click();

  await page.locator('button[data-worktree-branch="main"]').click();
  await waitForTerminals(electronApp, page, 1);
}

/** Waits until every visible terminal is backed by a running shell session */
async function waitForTerminals(electronApp: ElectronApplication, page: Page, count: number) {
  await expect(page.locator('.claude-terminal-root')).toHaveCount(count);
  await expect
    .poll(() =>
      electronApp.evaluate(() => {
        const { __vibetreeSessionManager: manager } = global as unknown as {
          __vibetreeSessionManager: ShellSessionManager;
        };
        return manager.getAllSessions().length;
      })
    )
    .toBe(count);
}

test.describe('Terminal Split Close Retry', () => {
  let electronApp: ElectronApplication;
  let page: Page;
  let dummyRepoPath: string;

  test.beforeEach(async () => {
    // Create a dummy git repository for testing
    const { repoPath } = createTestGitRepo({ nameSuffix: 'repo-split-close' });
    dummyRepoPath = repoPath;

    // Disable all hooks for this test repo
    execSync('git config core.hooksPath /dev/null', { cwd: dummyRepoPath });

    const testMainPath = path.join(__dirname, '../dist/main/test-index.js');
    console.log('Using test main file:', testMainPath);

    // In CI, we need to specify the app directory explicitly
    const appDir = path.join(__dirname, '..');

    electronApp = await electron.launch({
      env: {
        ...process.env,
        NODE_ENV: 'test',
        TEST_MODE: 'true',
        DISABLE_QUIT_DIALOG: 'true' // Prevent blocking on quit dialog
      },
      args: [testMainPath],
      cwd: appDir
    });

    page = await electronApp.firstWindow();
    await page.waitForLoadState('domcontentloaded');
  }, 45000);

  test.afterEach(async () => {
    await closeElectronApp(electronApp);

    // Clean up the dummy repository
    cleanupTestGitRepo(dummyRepoPath);
  });

  test('should allow closing terminal split', async () => {
    test.setTimeout(60000);

    await page.waitForLoadState('domcontentloaded');

    // Navigate to worktree terminal
    await navigateToWorktree(electronApp, page, dummyRepoPath);

    // Verify initial terminal is present
    const initialTerminal = page.locator('.claude-terminal-root').first();
    await expect(initialTerminal).toBeVisible();

    // Count initial terminals (should be 1)
    const initialTerminalCount = await page.locator('.claude-terminal-root').count();
    expect(initialTerminalCount).toBe(1);

    // Split the terminal to create a second one
    const splitButton = page.locator('button[title="Split Terminal Vertically"]').first();
    await expect(splitButton).toBeVisible();
    await splitButton.click();

    await waitForTerminals(electronApp, page, 2);

    // Close the first terminal
    const closeButton = page.locator('button[title="Close Terminal"]').first();
    await expect(closeButton).toBeVisible();
    await closeButton.click();

    await waitForTerminals(electronApp, page, 1);

    // Verify the remaining terminal has the disabled close button
    const disabledCloseButton = page.locator('button[title="Cannot close last terminal"]').first();
    await expect(disabledCloseButton).toBeVisible();
    await expect(disabledCloseButton).toBeDisabled();
  });

  test('should allow multiple rapid close attempts on different terminals', async () => {
    test.setTimeout(60000);

    await page.waitForLoadState('domcontentloaded');

    // Navigate to worktree terminal
    await navigateToWorktree(electronApp, page, dummyRepoPath);

    // Create 3 terminals by splitting twice
    const splitButton = page.locator('button[title="Split Terminal Vertically"]').first();
    await splitButton.click();
    await waitForTerminals(electronApp, page, 2);
    await splitButton.click();
    await waitForTerminals(electronApp, page, 3);

    // Close two different terminals without waiting for the first to finish
    const closeButtons = page.locator('button[title="Close Terminal"]');
    await closeButtons.nth(1).click();
    await closeButtons.nth(0).click();
    await waitForTerminals(electronApp, page, 1);

    // Verify the last terminal cannot be closed
    const disabledCloseButton = page.locator('button[title="Cannot close last terminal"]').first();
    await expect(disabledCloseButton).toBeVisible();
    await expect(disabledCloseButton).toBeDisabled();
  });

  test('should display detailed backtrace when terminal close fails', async () => {
    test.setTimeout(60000);

    // Collect console messages from both renderer and main process
    // Set up listeners BEFORE any navigation to catch all messages
    const consoleMessages: string[] = [];
    const mainConsoleMessages: string[] = [];

    // Renderer process console - capture ALL console output first
    const consoleHandler = (msg: any) => {
      consoleMessages.push(msg.text());
    };
    page.on('console', consoleHandler);

    // Main process console (includes [TEST MODE] Error dialog messages)
    const mainConsoleHandler = (msg: any) => {
      mainConsoleMessages.push(msg.text());
    };
    electronApp.on('console', mainConsoleHandler);

    await page.waitForLoadState('domcontentloaded');

    // Navigate to worktree terminal
    await navigateToWorktree(electronApp, page, dummyRepoPath);

    // Split the terminal to create a second one
    const splitButton = page.locator('button[title="Split Terminal Vertically"]').first();
    await expect(splitButton).toBeVisible();
    await splitButton.click();

    await waitForTerminals(electronApp, page, 2);

    // Make session termination fail with a specific error. Terminal traffic
    // runs over WebSocket to the embedded server, so the failure is injected
    // by patching the session manager exposed by the test entry point.
    await electronApp.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const manager = (global as any).__vibetreeSessionManager;
      (global as any).__originalTerminate = manager.terminateSession;
      manager.terminateSession = async () => ({
        success: false,
        error: 'Process is locked and cannot be terminated (EPERM)'
      });
    });

    // Clear previous console messages
    consoleMessages.length = 0;
    mainConsoleMessages.length = 0;

    // Try to close the first terminal - this should fail and show error with backtrace
    const closeButton = page.locator('button[title="Close Terminal"]').first();
    await expect(closeButton).toBeVisible();
    await closeButton.click();

    // The terminal is removed from the UI despite the error
    await expect(page.locator('.claude-terminal-root')).toHaveCount(1);
    await expect
      .poll(() => [...consoleMessages, ...mainConsoleMessages].join('\n'))
      .toContain('Failed to terminate PTY process');

    // Restore the original terminate implementation
    await electronApp.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const manager = (global as any).__vibetreeSessionManager;
      if ((global as any).__originalTerminate) {
        manager.terminateSession = (global as any).__originalTerminate;
      }
    });

    // Combine all console messages
    const allMessages = [...consoleMessages, ...mainConsoleMessages].join('\n');

    // Should contain the specific error message from the API
    expect(allMessages).toContain('Process is locked and cannot be terminated (EPERM)');

    // Should contain error about failing to terminate with the specific reason
    expect(allMessages).toContain('Failed to terminate PTY process');

    // Should contain stack trace elements (at least one stack frame with "at")
    // The error.stack should include the stack trace with "at" prefix
    const hasStackTrace =
      allMessages.includes('at ') &&
      (allMessages.includes('handleTerminalClose') || allMessages.includes('TerminalController'));

    // The key validation: error logs should contain detailed information
    expect(allMessages).toContain('TerminalController');
    expect(hasStackTrace).toBe(true);

    // Verify error was logged (even if stack trace format varies)
    console.log('Console messages captured:', allMessages);

    // Clean up event listeners
    page.off('console', consoleHandler);
    electronApp.off('console', mainConsoleHandler);
  });
});
