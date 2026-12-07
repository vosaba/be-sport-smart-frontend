import { type APIRequestContext, type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test'

import { command, hasSeed, signIn, useLocalApi } from './seed'
import { sidewaysScroll } from './support/mockAccount'

// G2-C4, the sport detail, in a real browser as the seed parent (Dana) against the real API. Read only: no reseed, no
// saves (the entry slip is opened and closed, never saved); athletes are looked up by name, and sign-in is tried once
// more if another agent is reseeding. What the real formulas and the seed decide (ranks, levels, which measures a
// sport uses) is read from the API, never assumed.
// SPORT_SHOTS=<folder> also saves the screenshots for the design check.

const DESK = { width: 1440, height: 900 }
const MID = { width: 1000, height: 900 }
const PHONE = { width: 375, height: 812 }

type Athlete = { id: string; name: string; gender: string; plays: { sport: string; position: string | null }[] }
type Use = { measure: string; level: number }
type CatalogueRow = { key: string; slug: string; computation: string | null; uses: Use[] | null; positions: { key: string; slug: string }[] }
type Catalogue = { total: number; profilesReady: boolean; sports: CatalogueRow[] }
type Measure = { name: string; atFacility: boolean }
type Latest = { measure: string; value: string | null; notation: string | null; source: string }

async function shot(target: Page | Locator, name: string, fullPage = false) {
  const dir = process.env.SPORT_SHOTS
  if (!dir) return
  const page = 'goto' in target ? target : target.page()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(250)
  if ('goto' in target) await target.screenshot({ path: `${dir}/${name}.png`, fullPage })
  else await target.screenshot({ path: `${dir}/${name}.png` })
}

async function signInRetry(request: APIRequestContext) {
  try {
    await signIn(request, 'PARENT')
  } catch {
    await new Promise((r) => setTimeout(r, 1500))
    await signIn(request, 'PARENT')
  }
}

const post = async <T>(context: BrowserContext, path: string, data: object): Promise<T> => {
  const response = await command(context.request, path, data)
  expect(response.ok(), path).toBe(true)
  return (await response.json()) as T
}

/** The hit area of a control: its box, or its ::before when that is larger (B3a's .vh-hit). */
async function hitSize(locator: Locator) {
  return locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const before = getComputedStyle(el, '::before')
    const w = before.content !== 'none' && before.width !== 'auto' ? parseFloat(before.width) : 0
    const h = before.content !== 'none' && before.height !== 'auto' ? parseFloat(before.height) : 0
    return { width: Math.max(r.width, w), height: Math.max(r.height, h) }
  })
}

async function expectHit(locator: Locator, what: string) {
  const size = await hitSize(locator)
  expect(size.width, `${what} width`).toBeGreaterThanOrEqual(44)
  expect(size.height, `${what} height`).toBeGreaterThanOrEqual(44)
}

const panel = (page: Page, name: RegExp | string) => page.getByRole('region', { name })
const dialog = (page: Page, name: RegExp | string) => page.getByRole('dialog', { name })

test.describe('seed parent, real API (read only)', () => {
  test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')

  let athletes: Record<string, Athlete> = {}
  let catalogue: Catalogue
  let measures: Measure[]

  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signInRetry(context.request)
    const body = await post<{ athletes: { athlete: Athlete }[] }>(context, 'athletes/getAthletes', {})
    athletes = Object.fromEntries(body.athletes.map((a) => [a.athlete.name, a.athlete]))
    catalogue = await post<Catalogue>(context, 'core/getSportCatalog', {})
    measures = await post<Measure[]>(context, 'core/getAvailableMeasures', { includeFacility: true })
    expect(Object.keys(athletes)).toEqual(expect.arrayContaining(['Leo', 'Mia', 'Ava']))
  })

  /** Opens a path for one athlete (?a= selects them); closes the "Now showing" toast the link switch raises. */
  async function open(page: Page, name: string, path: string, size = DESK) {
    await page.setViewportSize(size)
    await page.goto(`${path}?a=${athletes[name].id}`)
    await expect(page.locator('main').getByRole('heading').first()).toBeVisible()
    const close = page.getByRole('status').getByRole('button', { name: 'Close' })
    await close.waitFor({ timeout: 3000 }).then(() => close.click({ timeout: 1500 }), () => undefined).catch(() => undefined)
  }

  async function latestOf(context: BrowserContext, name: string): Promise<Record<string, Latest>> {
    const values = await post<{ latest: Latest[] }>(context, 'athletes/getAthleteValues', { athleteId: athletes[name].id })
    return Object.fromEntries(values.latest.map((v) => [v.measure, v]))
  }

  test('1440: Leo’s Volleyball beside the list: Setter marked, age and gender from the profile, the uses rule', async ({ page, context }) => {
    await open(page, 'Leo', '/standings/volleyball')
    const region = panel(page, 'Volleyball for Leo')
    await expect(region).toBeVisible()
    await expect(region.getByRole('heading', { level: 2, name: 'Volleyball' })).toBeVisible()
    await expect(region.getByText(/^No\. \d+ of 33 for Leo$/)).toBeVisible()
    await expect(region.getByRole('heading', { level: 3, name: /^Leo plays this/ })).toBeVisible()
    // The list stays usable: no dialog, no close button, the row is the selected one.
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(region.getByRole('button', { name: 'Close' })).toHaveCount(0)
    await expect(page.locator('[data-slug="volleyball"]')).toHaveClass(/st-row--sel/)
    // Positions: six, Setter marked "Plays".
    const positions = region.locator('.sd-pos__row')
    await expect(positions).toHaveCount(6)
    const setter = positions.filter({ hasText: 'Setter' })
    await expect(setter).toHaveClass(/sd-pos__row--on/)
    await expect(setter.getByText('Plays')).toBeVisible()
    // Uses: the rule, from the real levels and Leo's real values.
    const volleyball = catalogue.sports.find((s) => s.key === 'volleyball')!
    const latest = await latestOf(context, 'Leo')
    const facility = new Set(measures.filter((m) => m.atFacility).map((m) => m.name))
    for (const use of volleyball.uses ?? []) {
      const row = region.locator(`.sd-uses li[data-measure="${use.measure}"]`)
      await expect(row).toBeVisible()
      const v = latest[use.measure]
      if (v?.source === 'Profile') await expect(row).toContainText('From the profile · Edit profile')
      else if (facility.has(use.measure) && !v?.value) await expect(row).toContainText('Combine Day')
      else if (v?.notation === 'NotSure') await expect(row).toContainText('Not sure · fill to sharpen')
      else if (v?.notation === 'DidntTest') await expect(row).toContainText('Didn’t test · fill to sharpen')
      else if (!v?.value) await expect(row).toContainText('Empty · fill to sharpen')
    }
    for (const m of ['age', 'gender']) {
      if (!(volleyball.uses ?? []).some((u) => u.measure === m)) continue
      const row = region.locator(`.sd-uses li[data-measure="${m}"]`)
      await expect(row.getByRole('button', { name: /fill to sharpen/ })).toHaveCount(0)
      await expect(row.getByRole('button', { name: 'Edit profile' })).toBeVisible()
    }
    await expect(region.getByText(/^Age$/)).toBeVisible()
    // Combine Day: the block with "Request Combine Day" when Volleyball uses a timed event Leo has no value for.
    const pending = (volleyball.uses ?? []).some((u) => facility.has(u.measure) && !latest[u.measure]?.value)
    if (pending) {
      await expect(region.getByRole('heading', { level: 3, name: 'At Combine Day' })).toBeVisible()
      await expect(region.getByRole('link', { name: 'Request Combine Day' })).toHaveAttribute('href', '/combine-day')
    }
    // The actions row: C5's "Compare with…" and C6's "Share sport page".
    await expect(region.getByTestId('sport-actions').getByRole('button', { name: 'Compare with…' })).toBeVisible()
    await expect(region.getByTestId('sport-actions').getByRole('button', { name: 'Share sport page' })).toHaveCount(1)
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-1440-leo-volleyball')
    await shot(region, 'app-1440-leo-volleyball-panel')
  })

  test('1440: on /standings the panel shows the No. 1 sport; choosing a row pushes, then replaces', async ({ page }) => {
    await open(page, 'Mia', '/standings')
    const first = await page.locator('[data-slug]').first().getAttribute('data-slug')
    const firstName = (await page.locator('[data-slug]').first().locator('.st-nm').textContent())!.trim()
    await expect(panel(page, `${firstName} for Mia`)).toBeVisible()
    await expect(panel(page, `${firstName} for Mia`).getByText('No. 1 of 33 for Mia')).toBeVisible()
    await shot(page, 'app-1440-mia-standings')
    const second = page.locator('[data-slug]').nth(1)
    const secondSlug = await second.getAttribute('data-slug')
    await second.locator('.st-nm').click()
    await expect(page).toHaveURL(new RegExp(`/standings/${secondSlug}$`))
    const third = page.locator('[data-slug]').nth(2)
    const thirdSlug = await third.getAttribute('data-slug')
    await third.locator('.st-nm').click()
    await expect(page).toHaveURL(new RegExp(`/standings/${thirdSlug}$`))
    await page.goBack()
    await expect(page).toHaveURL(/\/standings$/)
    expect(first).not.toBe(secondSlug)
  })

  test('Mia: the top sport she doesn’t play reads "Not one of Mia’s sports yet"', async ({ page, context }) => {
    const ranked = await post<{ sports: { name: string; result: unknown }[] }>(context, 'athletes/evaluateAthlete', { athleteId: athletes.Mia.id })
    expect(ranked.sports.length).toBeGreaterThan(0)
    await open(page, 'Mia', '/standings')
    const played = new Set(athletes.Mia.plays.map((p) => p.sport))
    const slugs = await page.locator('[data-slug]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.slug!))
    const slug = slugs.find((s) => !played.has(catalogue.sports.find((c) => c.slug === s)!.key))!
    await page.locator(`[data-slug="${slug}"] .st-nm`).click()
    const region = page.getByRole('region', { name: / for Mia$/ })
    await expect(region.getByRole('heading', { level: 3, name: 'Not one of Mia’s sports yet' })).toBeVisible()
    await expect(region.getByText(/add it to her profile and it is marked here\.$/)).toBeVisible()
    await shot(region, 'app-1440-mia-not-played')
  })

  test('1440: Ava’s Swimming gives the kind verdict; "fill to sharpen" opens the entry slip (closed unsaved)', async ({ page, context }) => {
    await open(page, 'Ava', '/standings/swimming')
    const region = panel(page, 'Swimming for Ava')
    await expect(region.getByRole('heading', { level: 3, name: /^Ava plays this/ })).toBeVisible()
    const row = (await post<{ sports: { name: string; result: unknown }[] }>(context, 'athletes/evaluateAthlete', { athleteId: athletes.Ava.id }))
    expect(row.sports.length).toBeGreaterThan(0)
    const tier = await region.locator('.sd-head .vh-chip').getAttribute('class')
    if (!/top[123]\b/.test(tier ?? '')) {
      await expect(region.getByRole('heading', { level: 3, name: 'Ava plays this. Keep playing.' })).toBeVisible()
      await expect(region.getByText(/^On today’s card swimming sits lower, and that is fine\./)).toBeVisible()
    }
    await shot(region, 'app-1440-ava-swimming-panel')
    const fill = region.getByRole('button', { name: /^fill to sharpen/ }).first()
    if (await fill.count()) {
      await fill.click()
      const slip = page.getByRole('dialog')
      await expect(slip).toBeVisible()
      await shot(page, 'app-1440-ava-swimming-slip')
      await page.keyboard.press('Escape')
      await expect(slip).toHaveCount(0)
      await expect(fill).toBeFocused()
    }
  })

  test('1000: over the dimmed list; Escape, ✕ and Back close it; focus returns to the row', async ({ page }) => {
    await open(page, 'Leo', '/standings', MID)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const link = page.locator('[data-slug="volleyball"] .st-nm')
    await link.focus()
    await page.keyboard.press('Enter')
    const dlg = dialog(page, 'Volleyball for Leo')
    await expect(dlg).toBeVisible()
    await expect(dlg).toHaveAttribute('aria-modal', 'true')
    await expect(page).toHaveURL(/\/standings\/volleyball$/)
    await shot(page, 'app-1000-leo-volleyball')
    // Focus stays inside.
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab')
      expect(await dlg.evaluate((el) => el.contains(document.activeElement))).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dlg).toHaveCount(0)
    await expect(page).toHaveURL(/\/standings$/)
    await expect(link).toBeFocused()
    // ✕
    await link.click()
    await expect(dlg).toBeVisible()
    await dlg.getByRole('button', { name: 'Close' }).click()
    await expect(dlg).toHaveCount(0)
    await expect(page).toHaveURL(/\/standings$/)
    await expect(link).toBeFocused()
    // Back
    await link.click()
    await expect(dlg).toBeVisible()
    await page.goBack()
    await expect(dlg).toHaveCount(0)
    await expect(page).toHaveURL(/\/standings$/)
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
  })

  test('a deep link: closing stays in the app (/standings, replaced)', async ({ page }) => {
    await page.setViewportSize(MID)
    await page.goto('about:blank')
    await page.goto(`/standings/volleyball?a=${athletes.Mia.id}`)
    const dlg = dialog(page, 'Volleyball for Mia')
    await expect(dlg).toBeVisible()
    await dlg.getByRole('button', { name: 'Close' }).click()
    await expect(page).toHaveURL(/\/standings$/)
    await expect(page.getByRole('heading', { level: 1, name: /^Mia’s standings/ })).toBeVisible()
    // The pasted entry was replaced: Back leaves for the page before (about:blank), not the panel again.
    await page.goBack()
    await expect(page).not.toHaveURL(/\/standings\/volleyball/)
  })

  test('switching athlete while on a sport keeps the sport', async ({ page }) => {
    await open(page, 'Mia', '/standings/volleyball')
    await expect(panel(page, 'Volleyball for Mia')).toBeVisible()
    await page.getByRole('navigation', { name: 'Athletes and family' }).getByRole('link', { name: /^Leo/ }).click()
    await expect(panel(page, 'Volleyball for Leo')).toBeVisible()
    await expect(page).toHaveURL(/\/standings\/volleyball$/)
    await expect(panel(page, 'Volleyball for Leo').locator('.sd-pos__row--on')).toContainText('Setter')
  })

  test('375: a full page with "← Standings"; no sideways scroll; 44 px hit areas; keyboard', async ({ page }) => {
    await open(page, 'Leo', '/standings', PHONE)
    await page.locator('[data-slug="volleyball"] .st-nm').click()
    await expect(page).toHaveURL(/\/standings\/volleyball$/)
    const region = panel(page, 'Volleyball for Leo')
    await expect(region).toBeVisible()
    await expect(page.locator('[data-slug]')).toHaveCount(0)
    await expect(region.getByRole('heading', { level: 2, name: 'Volleyball' })).toBeFocused()
    await expect(page.getByRole('navigation', { name: /tabs|Main/i }).or(page.locator('.shell-tabbar'))).toBeVisible()
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-375-leo-volleyball', true)
    await shot(page, 'app-375-leo-volleyball-top')
    const back = page.getByRole('link', { name: 'Standings', exact: true }).first()
    await expectHit(back, 'back row')
    for (const b of await region.getByRole('button').all()) await expectHit(b, `button ${await b.textContent()}`)
    for (const l of await region.getByRole('link').all()) await expectHit(l, `link ${await l.textContent()}`)
    // Scrolled down: what the sport uses and Combine Day.
    await region.getByRole('heading', { level: 3, name: 'What this sport uses' }).scrollIntoViewIfNeeded()
    await shot(page, 'app-375-leo-volleyball-uses')
    await back.click()
    await expect(page).toHaveURL(/\/standings$/)
    await expect(page.locator('[data-slug="volleyball"] .st-nm')).toBeFocused()
  })

  test('375: Ava’s Swimming, a played sport that ranks low', async ({ page }) => {
    await open(page, 'Ava', '/standings/swimming', PHONE)
    const region = panel(page, 'Swimming for Ava')
    await expect(region).toBeVisible()
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-375-ava-swimming-top')
    await shot(page, 'app-375-ava-swimming', true)
  })
})
