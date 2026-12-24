import { expect, test } from '@playwright/test';
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const PROJECTS = ['billing-service', 'mobile-app', 'design-system', 'infrastructure'];

let code: string;

test.beforeAll(() => {
  code = fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-project-tabs-'));
  for (const name of PROJECTS) execFileSync('git', ['init', '-q', path.join(code, name)]);
});

test.afterAll(() => fs.rmSync(code, { recursive: true, force: true }));

test('project tabs scroll on a phone and leave the add button in reach', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const addProject = page.getByRole('button', { name: 'Add project' });
  const folder = page.getByPlaceholder('/path/to/your/project');

  for (const name of PROJECTS) {
    await addProject.click();
    await folder.fill(path.join(code, name));
    await page.locator('button[type="submit"]').click();
    // The project also shows up among the picker's recent ones while it closes
    await expect(folder).toBeHidden();
    await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 0.95 });
  }

  await expect(addProject).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Toggle theme' })).toBeInViewport({ ratio: 1 });
});
