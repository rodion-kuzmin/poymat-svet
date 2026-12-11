import { defineConfig, devices } from '@playwright/test';

const previewUrl = 'http://127.0.0.1:4173/';
const publicUrl = process.env.SMOKE_BASE_URL;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  timeout: 50_000,
  workers: process.env.CI ? 1 : 2,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: publicUrl || previewUrl, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], channel: 'chromium' } },
    { name: 'firefox-narrow', use: { ...devices['Desktop Firefox'], viewport: { width: 390, height: 844 } } },
  ],
  webServer: publicUrl ? undefined : {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: previewUrl,
  },
});
