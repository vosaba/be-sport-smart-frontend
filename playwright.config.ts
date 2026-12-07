import { defineConfig, devices } from '@playwright/test'

// Browser flows (`npm run e2e`) against the local stack that is already running: Vite on :5174 (tmux session
// "bss") and the backend on :8080 (docker compose), see ~/projects/run/be-sport-smart/README.md.
// Chromium only. Another address: E2E_BASE_URL=http://host:port npm run e2e
export default defineConfig({
  testDir: './e2e',
  // Loads / and /scorecard once before the tests, so a cold Vite (after code changes) doesn't time out the first test.
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  outputDir: 'test-results',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5174',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
})
