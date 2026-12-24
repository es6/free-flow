import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5173'
const reuseExistingServer = !process.env.CI

export default defineConfig({
  testDir: './tests',
  workers: 1,
  use: { baseURL, channel: 'chrome' },
  webServer: [{
    command: 'cargo run --locked --manifest-path ../server/Cargo.toml',
    url: 'http://127.0.0.1:' + (process.env.FREE_FLOW_API_PORT ?? '3817') + '/health',
    reuseExistingServer,
    timeout: 180_000,
  }, {
    command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173 --strictPort',
    url: baseURL,
    reuseExistingServer,
    timeout: 60_000,
  }],
})
