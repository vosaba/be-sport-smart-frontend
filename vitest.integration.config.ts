import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import react from '@vitejs/plugin-react-swc'
import { defineConfig } from 'vitest/config'

// Integration tests (`npm run test:integration`): the real API client, stores and current-athlete source against the
// local backend on :8080 (BSS_API overrides it) with the dev seed (made-up .test family, never real users). Each run
// reseeds first. The seed passwords come from the run folder's .seed-credentials (BSS_SEED_CREDENTIALS overrides the
// path), are handed to the tests in memory and never printed; without the file the suite is skipped.
const credentialsPath = process.env.BSS_SEED_CREDENTIALS ?? join(homedir(), 'projects/run/be-sport-smart/.seed-credentials')

const SEED_KEYS = ['PARENT', 'NEW_PARENT', 'STAFF'].flatMap((a) => [`SEED_${a}_EMAIL`, `SEED_${a}_PASSWORD`])

// The backend rewrites the file on every reseed (another session may be reseeding), so a read can catch it half
// written: retry briefly until every key is there.
function readSeedCredentials(): Record<string, string> | null {
  for (let attempt = 0; attempt < 10; attempt++) {
    if (existsSync(credentialsPath)) {
      const entries = readFileSync(credentialsPath, 'utf8').split('\n')
        .filter((line) => line.includes('=') && !line.startsWith('#'))
        .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim()])
      const values: Record<string, string> = Object.fromEntries(entries)
      if (SEED_KEYS.every((key) => values[key])) return values
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200)
  }
  console.warn(`Integration tests skipped: no complete seed credentials at ${credentialsPath}`)
  return null
}

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/setupTests.ts'],
    include: ['src/**/*.integration.test.{ts,tsx}'],
    restoreMocks: true,
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
    provide: {
      apiBase: process.env.BSS_API ?? 'http://localhost:8080',
      seedCredentials: readSeedCredentials(),
    },
  },
})
