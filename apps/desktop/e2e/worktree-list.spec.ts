import { test, expect } from '@playwright/test';
import { ElectronApplication, Page } from 'playwright';
import { closeElectronApp, launchElectronApp } from './helpers/test-launcher';
import { cleanupTestGitRepo, createTestGitRepo } from './helpers/test-git-repo';

const LONG_BRANCH = 'let-customers-prorate-seat-changes-on-the-next-monthly-invoice';

test.describe('Worktree list', () => {
  let app: ElectronApplication;
  let page: Page;
  let repoPath: string;
  let worktreePath: string | undefined;

  test.beforeEach(async () => {
    ({ repoPath, worktreePath } = createTestGitRepo({
      nameSuffix: 'worktree-list',
      createWorktree: true,
      worktreeBranch: LONG_BRANCH
    }));
    app = await launchElectronApp();
    page = await app.firstWindow();
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, repoPath);
    await page.getByRole('button', { name: 'Open Project Folder' }).click();
  });

  test.afterEach(async () => {
    await closeElectronApp(app);
    cleanupTestGitRepo(repoPath, worktreePath);
  });

  test('keeps a long branch name inside the sidebar', async () => {
    const row = page.locator(`button[data-worktree-branch="${LONG_BRANCH}"]`);
    await expect(row).toBeVisible();
    await expect(row).toHaveAttribute('title', LONG_BRANCH);

    const overflow = await row.evaluate((element) => {
      const viewport = element.closest('[data-radix-scroll-area-viewport]')!;
      return viewport.scrollWidth - viewport.clientWidth;
    });
    expect(overflow).toBe(0);
  });
});
