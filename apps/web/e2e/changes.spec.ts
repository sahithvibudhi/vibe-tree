import * as fs from 'fs';
import * as path from 'path';
import { expect, test } from '@playwright/test';
import { FIXTURE_REPO } from '../playwright.config';

const README = path.join(FIXTURE_REPO, 'README.md');
const NEW_FILE = path.join(FIXTURE_REPO, 'created-by-agent.ts');
const ORIGINAL_README = '# e2e fixture\n';

test.afterEach(() => {
  fs.writeFileSync(README, ORIGINAL_README);
  fs.rmSync(NEW_FILE, { force: true });
});

test('changes view shows new files and follows edits made on disk', async ({ page }) => {
  fs.writeFileSync(README, `${ORIGINAL_README}first edit\n`);
  fs.writeFileSync(NEW_FILE, 'export const answer = 42;\n');

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Worktrees' })).toBeVisible({ timeout: 20000 });
  await page
    .getByRole('button', { name: /^(main|master)/ })
    .first()
    .click();
  await page.getByTestId('toggle-changes').click();

  const changes = page.getByTestId('changes');
  await expect(changes.getByText('2 files')).toBeVisible({ timeout: 15000 });
  await changes.getByRole('button', { name: /created-by-agent\.ts/ }).click();
  await expect(changes.getByText('export const answer = 42;')).toBeVisible();

  await changes.getByRole('button', { name: /README\.md/ }).click();
  await expect(changes.getByText('first edit')).toBeVisible();
  fs.writeFileSync(README, `${ORIGINAL_README}second edit\n`);
  await expect(changes.getByText('second edit')).toBeVisible({ timeout: 15000 });
});
