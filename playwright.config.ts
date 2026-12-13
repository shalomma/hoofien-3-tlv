import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 12_000 },
  use: {
    browserName: 'chromium',
    baseURL: 'http://127.0.0.1:4182',
    launchOptions: { args: ['--enable-unsafe-swiftshader', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] },
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
    trace: process.env.PW_TRACE ? 'retain-on-failure' : 'off',
    actionTimeout: 15_000,
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4182 --strictPort',
    url: 'http://127.0.0.1:4182',
    reuseExistingServer: false,
    timeout: 20_000,
  },
})
