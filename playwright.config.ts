import { defineConfig, devices } from '@playwright/test';

const port = 8799;

// Runs against the real Worker and the built site, with the production security headers.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 4,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: { baseURL: `http://localhost:${port}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npx wrangler dev --port ${port}`,
    url: `http://localhost:${port}/api/v1/filters`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
