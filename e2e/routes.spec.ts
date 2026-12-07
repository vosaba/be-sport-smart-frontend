import { expect, type Page, test } from '@playwright/test'

// B3b: every route of the redesign in a real browser, as a guest (signed-in flows with the dev seed: seed.spec.ts).
// Vite's dev server is a development build, so routes for pages not built yet show their "Coming soon" placeholder.

const PLACEHOLDERS: [string, string][] = [
  ['/combine-day', 'CombineDay'], ['/sports/volleyball', 'SportPage'], ['/shared/AbC123', 'SharedCard'],
]

const ALL_ROUTES = ['/', '/scorecard', '/standings', '/standings/volleyball', '/sign-in', '/sign-up', '/forgot-password', '/terms', '/privacy', '/sport-score-data', '/no-such-page', '/growth', '/family', ...PLACEHOLDERS.map(([p]) => p)]

function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

async function settle(page: Page) {
  await page.waitForLoadState('networkidle')
  await expect(page.locator('#root')).not.toBeEmpty()
}

test('/evaluation redirects to /scorecard, which still ranks sports through the backend', async ({ page }) => {
  const errors = collectErrors(page)
  const evaluation = page.waitForResponse((r) => r.url().includes('/api/v1/core/evaluateComputations'))
  await page.goto('/evaluation')
  await expect(page).toHaveURL(/\/scorecard$/)
  expect((await evaluation).status()).toBe(200)
  expect(errors).toEqual([])
})

test('a guest on / sees the landing page (G6-C4)', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { level: 1, name: 'There’s a sport with your name on it.' })).toBeVisible()
})

test('/admin/combine-day is the staff page now (G5-C9): a guest is sent away, not shown a placeholder', async ({ page }) => {
  await page.goto('/admin/combine-day')
  await expect(page.getByTestId('coming-soon')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1, name: 'Combine Day requests' })).toHaveCount(0)
})

for (const [path, name] of PLACEHOLDERS) {
  test(`${path} shows its development placeholder`, async ({ page }) => {
    const errors = collectErrors(page)
    await page.goto(path)
    await expect(page.getByTestId('coming-soon')).toHaveAttribute('data-page', name)
    await expect(page).toHaveURL(new RegExp(`${path.replace(/\//g, '\\/')}$`))
    expect(errors).toEqual([])
  })
}

test('/growth for a guest asks who the card is for (G6-C3); /family sends a guest to sign in, coming back', async ({ page }) => {
  const errors = collectErrors(page)
  await page.goto('/growth')
  await expect(page.getByRole('dialog', { name: 'Who are you measuring?' }).or(page.getByTestId('growth-guest-who'))).toBeVisible()
  await page.goto('/family')
  await expect(page).toHaveURL(/\/sign-in\?next=%2Ffamily$/)
  expect(errors).toEqual([])
})

for (const path of ['/standings', '/standings/volleyball']) {
  test(`${path} shows the standings (G2-C3)`, async ({ page }) => {
    const errors = collectErrors(page)
    await page.goto(path)
    // includeHidden: on a sport address the modal sport panel (G2-C4) hides the list from the accessibility tree.
    await expect(page.getByRole('heading', { level: 1, name: /standings/, includeHidden: true })).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`${path.replace(/\//g, '\\/')}$`))
    expect(errors).toEqual([])
  })
}

test('an unknown address shows the 404 page', async ({ page }) => {
  await page.goto('/no-such-page')
  await expect(page.getByRole('heading', { name: 'This page didn\'t make the cut' })).toBeVisible()
  await expect(page).toHaveTitle('Page not found · Be Sport Smart')
  // A MUI button rendered as a link keeps its own text colour (navy on gold), not B3a's link blue (tokens.css).
  // G6-C7: a guest's way back is "Home" (and "Standings").
  const button = page.getByRole('link', { name: 'Home', exact: true })
  await expect(button).toHaveCSS('color', 'rgb(20, 33, 61)')
  await expect(button).toHaveCSS('text-decoration-line', 'none')
  const SHOTS = process.env.NOTIFICATION_SHOTS
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/base-404-button.png` })
})

test('?a= is removed from the address (guest)', async ({ page }) => {
  await page.goto('/standings?a=some-athlete-id')
  await expect(page).toHaveURL(/\/standings$/)
  await page.goto('/combine-day?a=some-athlete-id')
  await expect(page).toHaveURL(/\/combine-day$/)
})

test('titles name the page, never an athlete', async ({ page }) => {
  await page.goto('/growth')
  await expect(page).toHaveTitle('Growth · Be Sport Smart')
  await page.goto('/shared/AbC123')
  await expect(page).toHaveTitle('Shared card · Be Sport Smart')
})

for (const width of [375, 1440]) {
  test(`nothing scrolls sideways at ${width} px on any route`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const wide: string[] = []
    for (const path of ALL_ROUTES) {
      await page.goto(path)
      await settle(page)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      if (overflow > 0) wide.push(`${path} (+${overflow}px)`)
    }
    expect(wide).toEqual([])
  })
}
