import { expect, type Page, test } from '@playwright/test'

import { command, hasSeed, reseed, type SeedIds, signIn, useLocalApi } from './seed'

// B3b phase 2: signed-in routing against the real backend with the dev seed (made-up .test family: Dana with Leo,
// Mia and Ava; a second parent with no athletes; an Admin-only staff account). Reseeds once before the file.
test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')

let seed: SeedIds

test.beforeAll(async ({ playwright }) => {
  const request = await playwright.request.newContext()
  seed = await reseed(request)
  await request.dispose()
})

// A saved value changes the shared seed; put it back for the next person.
test.afterAll(async ({ playwright }) => {
  const request = await playwright.request.newContext()
  await reseed(request)
  await request.dispose()
})

// The athlete an athlete page shows: the Standings title names them, and the stored choice holds their id.
const expectShowing = async (page: Page, name: keyof typeof seed.athletes) => {
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(`^${name}’s standings`) })).toBeVisible()
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), `bss.selectedAthlete.${seed.parentUserId}`))
    .toBe(seed.athletes[name])
}

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

test.describe('Dana (parent with athletes)', () => {
  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signIn(context.request, 'PARENT')
  })

  test('lands on /scorecard', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/scorecard$/)
  })

  test('?a= with a real id selects that athlete, is removed, and the choice is kept per parent', async ({ page }) => {
    await page.goto(`/standings?a=${seed.athletes.Mia}`)
    await expect(page).toHaveURL(/\/standings$/)
    await expectShowing(page, 'Mia')
    expect(await page.evaluate((key) => localStorage.getItem(key), `bss.selectedAthlete.${seed.parentUserId}`)).toBe(seed.athletes.Mia)

    // Kept on another athlete page: the Growth page (G3-C3) shows Mia's growth.
    await page.goto('/growth')
    await expect(page.getByRole('heading', { level: 1, name: 'Mia’s growth' })).toBeVisible()
    // /standings is G2-C3's page: its title names the current athlete.
    await page.goto('/standings')
    await expect(page.getByRole('heading', { level: 1, name: /^Mia’s standings/ })).toBeVisible()

    await page.goto(`/standings?a=${seed.athletes.Ava}`)
    await expect(page).toHaveURL(/\/standings$/)
    await expect(page.getByRole('heading', { level: 1, name: /^Ava’s standings/ })).toBeVisible()
  })

  test('?a= with an id that is not hers is removed and ignored', async ({ page }) => {
    await page.goto(`/standings?a=${seed.athletes.Leo}`)
    await expectShowing(page, 'Leo')
    await page.goto('/standings?a=00000000-0000-0000-0000-000000000001')
    await expect(page).toHaveURL(/\/standings$/)
    await expectShowing(page, 'Leo')
  })

  test('?a= on a family-wide page does not switch the athlete', async ({ page }) => {
    await page.goto(`/standings?a=${seed.athletes.Leo}`)
    await expectShowing(page, 'Leo')
    await page.goto(`/family?a=${seed.athletes.Ava}`)
    await expect(page).toHaveURL(/\/family$/)
    expect(await page.evaluate((key) => localStorage.getItem(key), `bss.selectedAthlete.${seed.parentUserId}`)).toBe(seed.athletes.Leo)
  })

  test('a saved value is there after a reload, and in the history', async ({ page, context }) => {
    const day = new Date(Date.parse(`${seed.seedDay}T00:00:00Z`) - 2 * 86_400_000).toISOString().slice(0, 10)
    const saved = await command(context.request, 'athletes/saveAthleteValues', {
      athleteId: seed.athletes.Mia, values: [{ measure: 'weight', value: '39.5', notation: null, measuredOn: day }],
    })
    expect(saved.status()).toBe(200)

    const values = page.waitForResponse((r) => r.url().endsWith('/athletes/getAthleteValues') && r.request().postDataJSON()?.athleteId === seed.athletes.Mia)
    await page.goto(`/growth?a=${seed.athletes.Mia}`)
    const latest = (await (await values).json()).latest as { measure: string; value: string | null; measuredOn: string | null }[]
    expect(latest.find((v) => v.measure === 'weight')).toMatchObject({ value: '39.5', measuredOn: day })

    const history = await command(context.request, 'athletes/getAthleteValues', { athleteId: seed.athletes.Mia, includeHistory: true })
    const rows = (await history.json()).history as { measure: string; value: string | null }[]
    expect(rows.filter((r) => r.measure === 'weight').map((r) => r.value)).toEqual(expect.arrayContaining(['38', '39.5']))
  })

  test('an athlete that is not hers answers 404', async ({ context }) => {
    const response = await command(context.request, 'athletes/evaluateAthlete', { athleteId: '00000000-0000-0000-0000-000000000001' })
    expect(response.status()).toBe(404)
    expect(await response.json()).toMatchObject({ status: 404 })
  })

  for (const width of [375, 1440]) {
    test(`signed-in pages have no sideways scroll at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      for (const path of ['/scorecard', '/standings', '/growth', '/family', '/combine-day', '/sports/volleyball']) {
        await page.goto(path)
        await page.waitForLoadState('networkidle')
        await noSidewaysScroll(page)
      }
    })
  }
})

test.describe('the second parent (no athletes)', () => {
  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signIn(context.request, 'NEW_PARENT')
  })

  test('lands on /family; athlete pages send her there too', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/family$/)
    await page.goto('/growth')
    await expect(page).toHaveURL(/\/family$/)
  })

  test("Dana's athlete ids are not hers: 404", async ({ context, page }) => {
    const response = await command(context.request, 'athletes/getAthleteValues', { athleteId: seed.athletes.Leo, includeHistory: false })
    expect(response.status()).toBe(404)
    await page.goto(`/family?a=${seed.athletes.Leo}`)
    await expect(page).toHaveURL(/\/family$/)
  })
})

test.describe('staff (Admin only)', () => {
  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signIn(context.request, 'STAFF')
  })

  test('lands on /sport-score-data, never asks for athletes, and parent pages send staff there', async ({ page }) => {
    const athleteCalls: string[] = []
    page.on('request', (r) => { if (r.url().includes('/api/v1/athletes/')) athleteCalls.push(r.url()) })
    // The staff page's own admin data is large and slow to leave mid-load; only the redirects count here.
    await page.route('**/api/v1/core/admin/**', (route) => route.abort())
    await page.goto('/')
    await expect(page).toHaveURL(/\/sport-score-data$/)
    for (const path of ['/family', '/scorecard', `/growth?a=${seed.athletes.Leo}`]) {
      await page.goto(path)
      await expect(page).toHaveURL(/\/sport-score-data$/)
    }
    // Give a stray athlete call time to start (the store would ask right after the user check).
    await page.waitForTimeout(1000)
    expect(athleteCalls).toEqual([])
  })

  test('athlete commands answer 403 for staff', async ({ context }) => {
    expect((await command(context.request, 'athletes/getAthletes', {})).status()).toBe(403)
  })
})
