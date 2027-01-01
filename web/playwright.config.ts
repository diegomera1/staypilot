import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 35_000,
  workers: 1,
  expect: { timeout: 6_000 },
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:6411',
    viewport: { width: 1440, height: 980 },
    locale: 'en-US',
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH },
  },
  webServer: [
    {
      command: '../api/bin/browser-server',
      url: 'http://127.0.0.1:6411/up',
      timeout: 120000,
      reuseExistingServer: false,
    },
  ],
})
