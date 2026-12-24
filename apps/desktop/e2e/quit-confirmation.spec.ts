import { test, expect } from '@playwright/test';
import { _electron as electron } from 'playwright';
import { cleanupTestGitRepo, createTestGitRepo } from './helpers/test-git-repo';
import { closeElectronApp, launchElectronApp } from './helpers/test-launcher';
import type { ShellSessionManager } from '@vibetree/core';
import path from 'path';
import fs from 'fs';

test.describe('Quit Confirmation Dialog', () => {
  test('with dialog disabled - should quit immediately without showing dialog', async () => {
    test.setTimeout(30000);

    // Use test-index.js like other e2e tests
    const testMainPath = path.join(__dirname, '../dist/main/test-index.js');
    const mainPath = fs.existsSync(testMainPath) ? testMainPath : path.join(__dirname, '..');

    const electronApp = await electron.launch({
      args: [mainPath],
      env: {
        ...process.env,
        NODE_ENV: 'test',
        TEST_MODE: 'true',
        DISABLE_QUIT_DIALOG: 'true' // Disable dialog (default for tests)
      }
    });

    const page = await electronApp.firstWindow();
    await page.waitForLoadState('domcontentloaded');

    // Check if app is running before quit
    const windowsBeforeQuit = await electronApp.evaluate(({ BrowserWindow }) => {
      return BrowserWindow.getAllWindows().length;
    });
    expect(windowsBeforeQuit).toBeGreaterThan(0);

    // Quit the app - should succeed immediately without showing dialog
    try {
      await electronApp.evaluate(({ app }) => {
        app.quit();
      });
    } catch {
      // evaluate might throw if app closes quickly - that's fine
    }

    // Wait for app to close
    try {
      await electronApp.close();
    } catch {
      // Already closed - that's fine
    }

    // If we get here without hanging, the test passed
    // The app quit cleanly without showing a dialog
  });

  test('closeElectronApp helper should close app cleanly', async () => {
    test.setTimeout(30000);

    // Use test-index.js like other e2e tests
    const testMainPath = path.join(__dirname, '../dist/main/test-index.js');
    const mainPath = fs.existsSync(testMainPath) ? testMainPath : path.join(__dirname, '..');

    const electronApp = await electron.launch({
      args: [mainPath],
      env: {
        ...process.env,
        NODE_ENV: 'test',
        TEST_MODE: 'true',
        DISABLE_QUIT_DIALOG: 'true'
      }
    });

    const page = await electronApp.firstWindow();
    await page.waitForLoadState('domcontentloaded');

    // Verify app is running
    const windowCount = await electronApp.evaluate(({ BrowserWindow }) => {
      return BrowserWindow.getAllWindows().length;
    });
    expect(windowCount).toBeGreaterThan(0);

    // Use the helper to close - should work cleanly
    await closeElectronApp(electronApp);

    // If we get here without hanging, the test passed
  });

  test('exits cleanly when quit is requested again while terminals are closing', async () => {
    const { repoPath } = createTestGitRepo({ nameSuffix: 'repo-quit-twice' });
    const electronApp = await launchElectronApp();
    try {
      const page = await electronApp.firstWindow();
      await electronApp.evaluate(({ dialog }, filePath) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filePath] });
      }, repoPath);
      await page.getByRole('button', { name: 'Open Project Folder' }).click();
      await page.locator('button[data-worktree-branch="main"]').click();
      await expect
        .poll(() =>
          electronApp.evaluate(() => {
            const { __vibetreeSessionManager: manager } = global as unknown as {
              __vibetreeSessionManager: ShellSessionManager;
            };
            return manager.getAllSessions().length;
          })
        )
        .toBe(1);

      const appProcess = electronApp.process();
      const exited = new Promise((resolve) =>
        appProcess.once('exit', (code, signal) => resolve({ code, signal }))
      );
      await electronApp.evaluate(({ app }) => {
        const { __vibetreeSessionManager: manager } = global as unknown as {
          __vibetreeSessionManager: ShellSessionManager;
        };
        // node-pty aborts the app if a shell is still alive past this point
        app.on('will-quit', () => {
          if (manager.getAllSessions().length > 0) app.exit(1);
        });
        app.quit();
        app.quit();
      });

      expect(await exited).toEqual({ code: 0, signal: null });
    } finally {
      await closeElectronApp(electronApp);
      cleanupTestGitRepo(repoPath);
    }
  });
});
