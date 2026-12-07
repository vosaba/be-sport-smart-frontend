import react from '@vitejs/plugin-react-swc'
import { defineConfig } from 'vitest/config'

// Unit and component tests (`npm test`). Kept apart from vite.config.ts, whose `define` copies
// process.env into the bundle. Browser flows are Playwright's (`npm run e2e`, folder e2e/).
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/setupTests.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // Runs against the real local API with the dev seed: `npm run test:integration` (vitest.integration.config.ts).
    exclude: ['src/**/*.integration.test.{ts,tsx}', 'node_modules/**'],
    restoreMocks: true,
    // CSS is skipped in tests except the token sheet, which tokens.test.ts reads (as ?raw) to check its values.
    css: { include: [/tokens\.css/] },
  },
})
