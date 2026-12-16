import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 45000,
  workers: 1,
  use: { baseURL: 'http://localhost:4179/coffee-journal/' },
  webServer: { command: 'node scripts/test-server.mjs', url: 'http://localhost:4179/coffee-journal/' },
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'], channel: process.env.COFFEE_DESKTOP_CHANNEL } },
    { name: 'chromium-android-emulation', use: { ...devices['Pixel 7'] } },
    { name: 'webkit-iphone-emulation', use: { ...devices['iPhone 13'] } },
  ],
})
