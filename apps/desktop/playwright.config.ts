import { defineConfig, devices } from '@playwright/test';
import { isolateShellProfile } from './e2e/helpers/shell-profile';

isolateShellProfile();

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1, // Use only 1 worker for Electron tests
  reporter: 'html',
  timeout: 120000,
  // Set globalTimeout to prevent overall test suite timeout issues
  // Increased from 15 minutes to 20 minutes to handle fork architecture cleanup delays
  globalTimeout: process.env.CI ? 1200000 : 0, // 20 minutes in CI, unlimited locally
  // Increase expect timeout for slow operations
  expect: {
    timeout: 10000
  },
  use: {
    trace: 'on-first-retry'
  },
  projects: [
    {
      name: 'electron',
      use: {
        ...devices['Desktop Chrome']
      }
    }
  ]
});
