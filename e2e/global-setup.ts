import { chromium, type FullConfig } from '@playwright/test'

// Warms Vite's dev server before the tests: after code changes the first page load makes Vite transform (and
// pre-bundle) the app's modules, which can take longer than a test's timeout and made routes.spec.ts's first test
// flaky. Loading / and /scorecard once, as a guest, does that work up front.
export default async function globalSetup(config: FullConfig): Promise<void> {
  const baseURL = config.projects[0]?.use.baseURL ?? 'http://localhost:5174'
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ baseURL })
    for (const path of ['/', '/scorecard']) {
      await page.goto(path, { waitUntil: 'networkidle', timeout: 120_000 })
      await page.locator('#root > *').first().waitFor({ state: 'attached', timeout: 60_000 })
    }
  } finally {
    await browser.close()
  }
}
