import { expect, type Page, test } from '@playwright/test'

import { command, hasSeed, signIn, useLocalApi } from './seed'

// G3-C1 acceptance: useGrowth() against the real API and the dev seed, on the development-only /dev/growth page.
// Read only: no reseed, no saves. Dates in the seed are relative to the seed day, so this checks states, not dates.
// Athletes are looked up by name (another run may reseed); sign-in is retried once.
// GROWTH_SHOTS=<folder> also saves a screenshot of each athlete's data for the report.

// The data list's test ids; the page's numbers on the gallery's charts (G3-C3) use some of the same ids.
const data = (page: Page) => page.getByTestId('growth-data')

test.describe('growth data, seed parent (read only)', () => {
  test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')

  let saves = 0

  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signIn(context.request, 'PARENT').catch(() => signIn(context.request, 'PARENT'))
    const response = await command(context.request, 'athletes/getAthletes', {})
    expect(response.status()).toBe(200)
    saves = 0
    context.on('request', (request) => { if (request.url().includes('/athletes/saveAthleteValues')) saves++ })
  })

  test.afterEach(() => expect(saves).toBe(0))

  async function show(page: Page, name: string) {
    await page.goto('/dev/growth')
    await page.getByRole('group', { name: 'Athlete' }).getByRole('button', { name }).click()
    await expect(page.getByTestId('growth-demo').getByText(new RegExp(`^${name} · born`))).toBeVisible()
    await expect(page.getByTestId('growth-status')).toHaveText('Status: ready')
    const dir = process.env.GROWTH_SHOTS
    if (dir) await page.getByTestId('growth-data').screenshot({ path: `${dir}/c1-data-${name.toLowerCase()}.png` })
  }

  test('Ava: three heights with ages from her birth month, her weight, the three metrics, velocity, and due', async ({ page }) => {
    await show(page, 'Ava')
    await expect(data(page).getByTestId('growth-kind')).toHaveText(/^history/)
    const heights = data(page).getByTestId('growth-heights').getByRole('listitem')
    await expect(heights).toHaveCount(3)
    // Born January 2017: every age reads "9 y …" or "10 y …" depending on the seed day; the first is the first height.
    await expect(heights.first()).toContainText('first height')
    for (const text of await heights.allTextContents()) expect(text).toMatch(/· \d+ y \d+ m · \d+(\.\d)? cm ·/)
    await expect(data(page).getByTestId('growth-metrics')).toHaveText(/^BMI \d+(\.\d+)? · BMI at 18 \d+(\.\d+)? · height at 18 \d+(\.\d+)?/)
    await expect(data(page).getByTestId('growth-velocity')).toHaveText(/^\d+\.\d cm\/year · by hand: /)
    await expect(data(page).getByTestId('growth-remeasure')).toHaveText(/^due · dueOn /)
    const velocity = await data(page).getByTestId('growth-velocity').textContent()
    const [, shown, byHand] = /^(\d+\.\d) cm\/year · by hand: .* = (\d+\.\d+)$/.exec(velocity ?? '') ?? []
    expect(Number(shown)).toBe(Math.round(Number(byHand) * 10) / 10)
  })

  test('Mia: one height, not due', async ({ page }) => {
    await show(page, 'Mia')
    await expect(data(page).getByTestId('growth-kind')).toHaveText(/^oneHeight/)
    await expect(data(page).getByTestId('growth-heights').getByRole('listitem')).toHaveCount(1)
    await expect(data(page).getByTestId('growth-remeasure')).toHaveText(/^not due · dueOn /)
  })
})
