import { defineConfig, devices } from '@playwright/test'

const url = 'http://localhost:4176/ultimate-2-studio/'

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { baseURL: url },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: process.env.EDGE_TEST ? 'msedge' : undefined } }],
  webServer: {
    command: 'node node_modules/vite/bin/vite.js preview --port 4176 --strictPort',
    url,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})


