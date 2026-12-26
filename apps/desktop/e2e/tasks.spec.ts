import { test, expect } from '@playwright/test';
import { ElectronApplication, Page } from 'playwright';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { closeElectronApp, launchElectronApp } from './helpers/test-launcher';
import { cleanupTestGitRepo, createTestGitRepo } from './helpers/test-git-repo';

test.describe('Tasks', () => {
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

  const addTask = async (title: string, button: string) => {
    await page.getByRole('button', { name: 'New task' }).click();
    await page.getByLabel('What should get done?').fill(title);
    await page.getByRole('button', { name: button }).click();
  };

  const row = (title: string, state: string) =>
    page
      .getByRole('region', { name: path.basename(repoPath) })
      .getByRole('button', { name: new RegExp(`^${title} ${state}`) });

  test.beforeEach(async () => {
    ({ repoPath } = createTestGitRepo({ nameSuffix: 'tasks' }));
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-tasks-'));
    for (const file of ['.bash_profile', '.bashrc']) {
      fs.writeFileSync(path.join(home, file), `PATH="${__dirname}/fixtures/bin:$PATH"\n`);
    }
    // Prints before the prompt is ready, like the macOS notice about zsh
    fs.appendFileSync(path.join(home, '.bash_profile'), 'echo shell greeting; sleep 0.5\n');
    await launch();
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, repoPath);
    await page.getByRole('button', { name: 'Open Project Folder' }).click();
    await page.locator('button[data-worktree-branch="main"]').waitFor();
    await page.getByTestId('tasks-button').click();
  });

  test.afterEach(async () => {
    await closeElectronApp(app);
    cleanupTestGitRepo(repoPath);
    fs.rmSync(home, { recursive: true, force: true });
  });

  test('runs an agent on a task, from the first question to done', async () => {
    test.setTimeout(90000);
    await addTask('ask before testing', 'Start task');

    await expect(page.getByText('Claude Code asks to use Bash')).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId('tasks-button')).toContainText('1');
    await page.getByRole('button', { name: 'Allow' }).click();
    await expect(page.locator('main').getByText('Finished: ask before testing')).toBeVisible();

    await page.getByLabel('Message Claude Code').fill('add a changelog');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.locator('main').getByText('Finished: add a changelog')).toBeVisible();

    await page.getByRole('button', { name: 'Open terminal' }).click();
    await expect(page.locator('.xterm-rows').first()).toContainText('tests allowed');
    await expect(page.locator('.xterm-rows').first()).not.toContainText(/shell greeting|\.txt/);
    await expect(page.locator('button[data-worktree-branch="ask-before-testing"]')).toBeVisible();

    await page.getByTestId('tasks-button').click();
    await row('ask before testing', 'Needs you').click();
    await page.getByRole('button', { name: 'Mark done' }).click();
    const finished = row('ask before testing', 'Done');
    const doneFold = page.getByRole('button', { name: '1 done' });
    await expect(finished).toBeHidden();
    await doneFold.click();
    await finished.click();
    await doneFold.click();
    await expect(finished).toBeHidden();

    await doneFold.click();
    await page.getByRole('button', { name: new RegExp(`^${path.basename(repoPath)}`) }).click();
    await expect(doneFold).toBeHidden();
    await expect(finished).toBeHidden();
  });

  test('keeps the steps and earlier turns of a task across a restart', async () => {
    test.setTimeout(90000);
    await addTask('fix it in steps', 'Start task');
    const agent = page.getByRole('region', { name: 'Agent' });
    await expect(agent.getByText('1 of 2 done')).toBeVisible({ timeout: 20000 });
    await page.getByLabel('Message Claude Code').fill('go on');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(agent.getByText('Finished: go on')).toBeVisible();

    await closeElectronApp(app);
    await launch();
    await row('fix it in steps', 'Paused').click();
    await expect(
      page.getByRole('region', { name: 'Agent' }).getByText('Finished: go on')
    ).toBeVisible();
    await page.getByRole('button', { name: /^fix it in steps 1 step done/ }).click();
    const earlier = page.getByRole('region', { name: 'Earlier' });
    await expect(earlier.getByText('Read the code')).toBeVisible();
    await expect(earlier.getByText('Write the fix')).toBeHidden();
  });

  test('keeps tasks for later across a restart', async () => {
    test.setTimeout(90000);
    await addTask('fix the login\nwrite the docs', 'Save for later');
    await expect(row('write the docs', 'Later')).toBeVisible();

    await closeElectronApp(app);
    await launch();
    await page.getByRole('button', { name: 'Start fix the login' }).click();
    await row('fix the login', 'Needs you').click({ timeout: 20000 });
    await expect(page.locator('main').getByText('Finished: fix the login')).toBeVisible();
    await expect(row('write the docs', 'Later')).toBeVisible();
  });
});
