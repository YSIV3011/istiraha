import { defineConfig, devices } from '@playwright/test'

const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }

export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://localhost:5199', trace: 'off' },
  webServer: {
    command: 'npx vite --port 5199 --strictPort',
    url: 'http://localhost:5199/istiraha/',
    reuseExistingServer: true,
    env: { VITE_DATA: 'memory' },
  },
  projects: [
    { name: 'edge-phone', use: { ...devices['Desktop Edge'], channel: 'msedge', ...phone } },
    { name: 'ci-chromium', use: { ...devices['Desktop Chrome'], ...phone } },
  ],
})
