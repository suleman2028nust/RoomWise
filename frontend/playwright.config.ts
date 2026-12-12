import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 90000,
  use: {
    baseURL: 'http://127.0.0.1:3100',
    channel: process.env.ROOMWISE_BROWSER_CHANNEL || 'chrome',
    viewport: { width: 1440, height: 940 },
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  webServer: [
    { command: 'npm run dev --prefix ../backend', url: 'http://localhost:3001/api/health', reuseExistingServer: true, env: { AI_PROVIDER: 'fallback' } },
    { command: 'npm run start -- --hostname 127.0.0.1 --port 3100', url: 'http://127.0.0.1:3100', reuseExistingServer: true },
  ],
});
