import { expect, test } from '@playwright/test'

// Smoke test: the app loads and talks to the backend. Flows built on the dev seed (made-up Parker family)
// come with scope B2 and later; this test needs no account and no data of its own.

test('home page loads without errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))

  const response = await page.goto('/')

  expect(response?.ok()).toBe(true)
  await expect(page.locator('#root')).not.toBeEmpty()
  expect(errors).toEqual([])
})

test('evaluation page ranks sports through the backend', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))

  const evaluation = page.waitForResponse((r) => r.url().includes('/api/v1/core/evaluateComputations'))
  await page.goto('/evaluation')
  const response = await evaluation

  expect(response.status()).toBe(200)
  expect(Array.isArray(await response.json())).toBe(true)
  await expect(page.getByText('Could not update your results. Please try again.')).toHaveCount(0)
  expect(errors).toEqual([])
})
