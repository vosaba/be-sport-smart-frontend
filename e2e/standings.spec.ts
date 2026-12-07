import { type APIRequestContext, type BrowserContext, expect, type Locator, type Page, type Route, test } from '@playwright/test'

import { API, command, hasSeed, signIn, useLocalApi } from './seed'
import { sidewaysScroll } from './support/mockAccount'

// G2-C3, the Standings page, in a real browser as the seed parent (Dana) against the real API. Read only: no
// reseed, no saves; athletes are looked up by name, and sign-in is tried once more if another agent is reseeding.
// - The order on the page is checked against the real EvaluateAthlete results and catalogue, ranked here by B4's
//   rules (row score = own computation or best position; ascending, ties by key, no score last).
// - No seed athlete has equal results, so "a sibling with equal results" (README decision 15) is Ava with her card
//   cut to her profile: her values answer with age and gender only, and her evaluation with what the real engine
//   gives for exactly those two (core/evaluateComputations, all 48 the same). Nothing is written.
// - Loading, failed and "profiles not ready" are drawn by holding or changing one real answer in the browser.
// STANDINGS_SHOTS=<folder> also saves the screenshots for the design check.

const DESK = { width: 1440, height: 900 }
const MID = { width: 768, height: 900 }
const PHONE = { width: 375, height: 812 }

type Athlete = { id: string; name: string; gender: string; plays: { sport: string; position: string | null }[] }
type CatalogueRow = { key: string; slug: string; computation: string | null; positions: { key: string; slug: string }[] }
type Catalogue = { total: number; profilesReady: boolean; sports: CatalogueRow[] }

async function shot(target: Page | Locator, name: string, fullPage = false) {
  const dir = process.env.STANDINGS_SHOTS
  if (!dir) return
  const page = 'goto' in target ? target : target.page()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(150)
  if ('goto' in target) await target.screenshot({ path: `${dir}/${name}.png`, fullPage })
  else await target.screenshot({ path: `${dir}/${name}.png` })
}

async function expectHit(locator: Locator, what: string) {
  const size = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const before = getComputedStyle(el, '::before')
    const w = before.content !== 'none' && before.width !== 'auto' ? parseFloat(before.width) : 0
    const h = before.content !== 'none' && before.height !== 'auto' ? parseFloat(before.height) : 0
    return { width: Math.max(r.width, w), height: Math.max(r.height, h) }
  })
  expect(size.width, `${what} width`).toBeGreaterThanOrEqual(44)
  expect(size.height, `${what} height`).toBeGreaterThanOrEqual(44)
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

/** B4's order (src/domain/sports/ranking.ts), from the real results: the slugs, top to bottom. */
function expectedOrder(catalogue: Catalogue, sports: { name: string; result: unknown }[]): string[] {
  const score = new Map(sports.map((s) => [s.name, typeof s.result === 'number' && Number.isFinite(s.result) ? s.result : null]))
  const rows = catalogue.sports.map((s) => {
    const own = s.computation ? score.get(s.computation) ?? null : null
    const best = s.positions.map((p) => score.get(p.key) ?? null).filter((v): v is number => v !== null).sort((a, b) => a - b)[0] ?? null
    return { key: s.key, slug: s.slug, score: s.computation ? own : best }
  })
  rows.sort((a, b) => {
    if (a.score === null || b.score === null) return a.score === b.score ? (a.key < b.key ? -1 : 1) : a.score === null ? 1 : -1
    return a.score - b.score || (a.key < b.key ? -1 : 1)
  })
  return rows.map((r) => r.slug)
}

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name: new RegExp(`^${name}’s standings`) })
const rows = (page: Page) => page.locator('[data-slug]')
const positionRows = (page: Page) => page.locator('[data-position]')
const chip = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test.describe('seed parent, real API (read only)', () => {
  test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')

  let athletes: Record<string, Athlete> = {}
  let catalogue: Catalogue

  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signInRetry(context.request)
    const body = await post<{ athletes: { athlete: Athlete }[] }>(context, 'athletes/getAthletes', {})
    athletes = Object.fromEntries(body.athletes.map((a) => [a.athlete.name, a.athlete]))
    catalogue = await post<Catalogue>(context, 'core/getSportCatalog', {})
    expect(Object.keys(athletes)).toEqual(expect.arrayContaining(['Leo', 'Mia', 'Ava']))
  })

  /** Opens /standings for one athlete; closes the "Now showing" toast the link switch raises. */
  async function open(page: Page, name: string, size = DESK, path = '/standings') {
    await page.setViewportSize(size)
    await page.goto(`${path}?a=${athletes[name].id}`)
    await expect(heading(page, name)).toBeVisible()
    const close = page.getByRole('status').getByRole('button', { name: 'Close' })
    await close.waitFor({ timeout: 3000 }).then(() => close.click(), () => undefined)
  }

  async function realOrder(context: BrowserContext, name: string) {
    const results = await post<{ sports: { name: string; result: unknown }[] }>(context, 'athletes/evaluateAthlete', { athleteId: athletes[name].id })
    return expectedOrder(catalogue, results.sports)
  }

  test('Leo: the catalogue count of rows, in the real order', async ({ page, context }) => {
    await open(page, 'Leo')
    await expect(rows(page)).toHaveCount(catalogue.total)
    expect(catalogue.total).toBe(33)
    expect(await rows(page).evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.slug))).toEqual(await realOrder(context, 'Leo'))
    // Scores never go down the list; ranks are competition ranks.
    const cells = await rows(page).evaluateAll((els) => els.map((e) => [e.querySelector('.st-c-rk')!.textContent, e.querySelector('.st-c-sc')!.textContent]))
    const scores = cells.map(([, s]) => Number(s))
    expect([...scores].sort((a, b) => a - b)).toEqual(scores)
    cells.forEach(([rank], i) => expect(Number(rank)).toBe(1 + scores.filter((s) => s < scores[i]).length))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Leo’s standings · ${catalogue.total} sports`)
    await expect(page.getByRole('img', { name: /^Ranking sharpness \d+ out of 100\. Home boxes add up to \d+, Combine Day adds the rest\.$/ })).toBeVisible()
    await expect(rows(page).locator('[data-slug="volleyball"]').or(page.locator('[data-slug="volleyball"]')).getByText('Plays')).toBeVisible()
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-1440-leo-ranked', true)
  })

  test('Mia, 1440: the ranked list; "What counts most" names measured boxes only (decision 17)', async ({ page, context }) => {
    await open(page, 'Mia')
    await expect(rows(page)).toHaveCount(catalogue.total)
    expect(await rows(page).evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.slug))).toEqual(await realOrder(context, 'Mia'))
    const countsMost = await page.locator('[data-slug] .st-c-im').allTextContents()
    expect(countsMost.filter((c) => c !== '—')).not.toHaveLength(0)
    for (const c of countsMost) expect(c).not.toMatch(/\bAge\b|\bGender\b/)
    await expect(page.locator('[data-slug="volleyball"]').getByText('Plays')).toBeVisible()
    await expect(page.locator('caption')).toHaveText(`All ${catalogue.total} sports ranked for Mia. A lower score is a closer match.`)
    await shot(page, 'app-1440-mia-ranked', true)
    await shot(page, 'app-1440-mia-top')
  })

  test('"Show positions" opens Volleyball 6, Football 5, Softball 4, Stunt Cheer 3', async ({ page }) => {
    await open(page, 'Leo')
    await chip(page, 'Show positions').click()
    await expect(chip(page, 'Show positions')).toHaveAttribute('aria-pressed', 'true')
    await expect(positionRows(page)).toHaveCount(18)
    const groups = await page.locator('[data-slug], [data-position]').evaluateAll((els) => {
      const count: Record<string, number> = {}
      let current = ''
      for (const e of els) {
        const el = e as HTMLElement
        if (el.dataset.slug) current = el.dataset.slug
        else count[current] = (count[current] ?? 0) + 1
      }
      return count
    })
    expect(groups).toEqual({ volleyball: 6, football: 5, softball: 4, 'stunt-cheer': 3 })
    await expect(positionRows(page).first()).toContainText(/1st of \d positions/)
    await expect(rows(page)).toHaveCount(catalogue.total)
    await shot(page, 'app-1440-leo-positions', true)
    // Detail: the Softball and Stunt Cheer groups (p05 A "Show positions").
    const softball = page.locator('[data-slug="softball"]')
    await softball.scrollIntoViewIfNeeded()
    await shot(page, 'app-1440-leo-positions-view')
  })

  test('highlight on Mia, then a tab switch to Leo: Volleyball and his Setter marked', async ({ page }) => {
    await open(page, 'Mia')
    await chip(page, 'Highlight Mia’s sports').click()
    await expect(page.locator('.st-row--hl')).toHaveCount(1)
    await expect(page.locator('.st-row--hl')).toHaveAttribute('data-slug', 'volleyball')
    await expect(rows(page)).toHaveCount(catalogue.total)
    await expect(page.getByText(/^Mia’s sports are marked: Volleyball, No\. \d+ of 33\. More sports are added in her profile\.$/)).toBeVisible()
    await shot(page, 'app-1440-mia-highlight')
    await page.getByRole('navigation', { name: 'Athletes and family' }).getByRole('link', { name: /^Leo/ }).click()
    await expect(heading(page, 'Leo')).toBeVisible()
    await expect(chip(page, 'Highlight Leo’s sports')).toHaveAttribute('aria-pressed', 'true')
    const setter = page.locator('[data-position="volleyball_setter"]')
    await expect(setter).toBeVisible()
    await expect(setter).toHaveClass(/st-pos--hl/)
    await expect(setter.getByText('Plays')).toBeVisible()
    await expect(page.locator('.st-row--hl')).toHaveAttribute('data-slug', 'volleyball')
    await expect(page.getByText(/^Leo’s sports are marked: Volleyball, No\. \d+ of 33 \(Setter, \d+(st|nd|rd|th) of 6 positions\)\. More sports are added in his profile\.$/)).toBeVisible()
    await page.locator('[data-slug="volleyball"]').scrollIntoViewIfNeeded()
    await shot(page, 'app-1440-leo-highlight')
  })

  test('Ava: the low-sharpness note; Swimming marked', async ({ page }) => {
    await open(page, 'Ava')
    await expect(page.getByText(/^Built from \d+ boxes\. With \w+ home boxes? still open the order below the top few is loose; it settles as the card fills\.$/)).toBeVisible()
    await expect(page.locator('[data-slug="swimming"]').getByText('Plays')).toBeVisible()
    await shot(page, 'app-1440-ava-low-sharpness')
    await open(page, 'Ava', PHONE)
    await expect(page.getByText(/^Built from \d+ boxes/)).toBeVisible()
    await shot(page, 'app-375-ava-low-sharpness')
  })

  test('Ava cut to her profile (equal results): no ranks or badges, decision 15’s line', async ({ page, context }) => {
    const ava = athletes.Ava
    const values = await post<{ latest: { measure: string; value: string | null; source: string }[] }>(context, 'athletes/getAthleteValues', { athleteId: ava.id })
    const profile = values.latest.filter((v) => v.source === 'Profile')
    expect(profile.map((v) => v.measure).sort()).toEqual(['age', 'gender'])
    const engine = await post<{ name: string; result: unknown }[]>(context, 'core/evaluateComputations', {
      type: 'Sport', measureValues: Object.fromEntries(profile.map((v) => [v.measure, v.value])),
    })
    expect(new Set(engine.map((e) => e.result)).size).toBe(1)
    const forAva = (route: Route) => route.request().postDataJSON()?.athleteId === ava.id
    const real = (route: Route) => route.fetch({ url: `${API}${new URL(route.request().url()).pathname}` })
    await page.route('**/api/v1/athletes/getAthleteValues', async (route) => {
      if (!forAva(route)) return route.fallback()
      const response = await real(route)
      const body = await response.json()
      await route.fulfill({ response, json: { ...body, latest: body.latest.filter((v: { source: string }) => v.source === 'Profile') } })
    })
    await page.route('**/api/v1/athletes/evaluateAthlete', async (route) => {
      if (!forAva(route)) return route.fallback()
      const response = await real(route)
      const body = await response.json()
      await route.fulfill({ response, json: { ...body, sports: engine } })
    })
    for (const [size, label] of [[DESK, '1440'], [PHONE, '375']] as const) {
      await open(page, 'Ava', size)
      await expect(page.getByRole('heading', { level: 2, name: 'Fill a few more boxes to see Ava’s standings.' })).toBeVisible()
      await expect(page.getByText('Every sport comes out the same on her card so far, so there is no order yet.')).toBeVisible()
      await expect(rows(page)).toHaveCount(0)
      await expect(page.getByText('The Best Choice')).toHaveCount(0)
      await expect(page.getByRole('link', { name: 'Open Ava’s scorecard' })).toHaveAttribute('href', '/scorecard')
      expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
      await shot(page, `app-${label}-ava-equal-results`)
    }
    // Her brothers and sisters still rank as usual.
    await open(page, 'Mia')
    await expect(rows(page)).toHaveCount(catalogue.total)
  })

  test('phones: the list, positions in place, a tap opens the sport; no sideways scroll; 44 px targets', async ({ page }) => {
    await open(page, 'Mia', PHONE)
    const list = page.getByRole('list', { name: `All ${catalogue.total} sports ranked for Mia. A lower score is a closer match.` })
    await expect(list).toBeVisible()
    await expect(rows(page)).toHaveCount(catalogue.total)
    await expect(page.getByText(`${catalogue.total} sports. Lower score, closer match.`)).toBeVisible()
    await expect(page.getByRole('img', { name: /^Ranking sharpness/ })).toContainText('Sharpness · sharper after Combine Day')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-375-mia-standings')
    for (const name of ['Highlight Mia’s sports', 'Show positions']) await expectHit(chip(page, name), name)
    const first = rows(page).first().locator('.st-mrow__in')
    expect((await first.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await expectHit(page.getByRole('button', { name: 'Volleyball: 6 positions' }), 'positions toggle')
    await page.getByRole('button', { name: 'Volleyball: 6 positions' }).click()
    await expect(positionRows(page)).toHaveCount(6)
    for (const row of await positionRows(page).all()) expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await page.locator('[data-slug="volleyball"]').scrollIntoViewIfNeeded()
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-375-mia-positions')
    await chip(page, 'Show positions').click()
    await expect(positionRows(page)).toHaveCount(18)
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await chip(page, 'Highlight Mia’s sports').click()
    await shot(page, 'app-375-mia-highlight-all-positions', true)
    // A tap on a row opens the sport.
    await page.locator('[data-slug="rowing"] .st-mrow__sc').click()
    await expect(page).toHaveURL(/\/standings\/rowing$/)
    // On a phone the sport is a full page in place of the list (G2-C4), with its way back.
    await expect(page.getByRole('region', { name: /^Rowing for / })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Standings' }).first()).toBeVisible()
  })

  test('768: the table without "What counts most", the chip under the name, no sideways scroll', async ({ page }) => {
    await open(page, 'Leo', MID)
    await expect(page.getByRole('columnheader')).toHaveText(['Compare', 'No.', 'Sport', 'Score', 'Open'])
    await chip(page, 'Show positions').click()
    await chip(page, 'Highlight Leo’s sports').click()
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-768-leo-positions', true)
  })

  test('keyboard: chips, name links and group toggles are reachable; Enter on a name opens it', async ({ page }) => {
    await open(page, 'Leo')
    await chip(page, 'Highlight Leo’s sports').focus()
    await page.keyboard.press('Tab')
    await expect(chip(page, 'Show positions')).toBeFocused()
    // Every name link and toggle in the list is reachable in order; the chevrons are not.
    const stops: string[] = []
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab')
      stops.push(await page.evaluate(() => {
        const el = document.activeElement as HTMLElement
        return `${el.tagName}:${el.getAttribute('aria-label') ?? el.textContent}`
      }))
    }
    expect(stops).toContain('A:Volleyball')
    expect(stops.some((s) => s.startsWith('BUTTON:') && s.includes('6 positions'))).toBe(true)
    expect(stops.filter((s) => s.startsWith('SVG'))).toEqual([])
    const focusVisible = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)
    expect(focusVisible).not.toBe('none')
    await page.getByRole('link', { name: 'Volleyball', exact: true }).focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/standings\/volleyball$/)
    await expect(page.locator('[data-slug="volleyball"]')).toHaveClass(/st-row--sel/)
  })

  test('/standings/<position slug> goes to its sport; an unknown slug is the 404', async ({ page }) => {
    await open(page, 'Leo', DESK, '/standings/volleyball-setter')
    await expect(page).toHaveURL(/\/standings\/volleyball$/)
    await page.goto('/standings/curling')
    await expect(page.getByRole('heading', { name: 'This page didn\'t make the cut' })).toBeVisible()
  })

  test('the "Not Recommended" tooltip on focus, when a row has that badge', async ({ page }) => {
    let found = false
    for (const name of ['Leo', 'Mia', 'Ava']) {
      await open(page, name)
      const tip = page.getByRole('button', { name: 'Not Recommended' })
      if (await tip.count() === 0) continue
      found = true
      await tip.first().focus()
      await expect(page.getByRole('tooltip').first()).toHaveText(`Suits ${name} less right now. Bodies change; check again next season.`)
      await expectHit(tip.first(), 'tooltip chip')
      await shot(page, 'app-1440-not-recommended-tooltip')
      break
    }
    test.skip(!found, 'no seed athlete has a "Not Recommended" sport today (covered by the unit tests)')
  })

  test('states in the browser: loading, failed, profiles not ready', async ({ page }) => {
    const mia = athletes.Mia
    // Loading: Mia's evaluation is held until the screenshot is taken.
    let release: () => void = () => undefined
    const held = new Promise<void>((r) => { release = r })
    await page.route('**/api/v1/athletes/evaluateAthlete', async (route) => {
      if (route.request().postDataJSON()?.athleteId !== mia.id) return route.fallback()
      await held
      await route.fallback()
    })
    for (const [size, label] of [[DESK, '1440'], [PHONE, '375']] as const) {
      await page.setViewportSize(size)
      await page.goto(`/standings?a=${mia.id}`)
      const loading = page.getByRole('status').filter({ hasText: 'Loading the standings…' })
      await expect(loading).toBeVisible()
      await expect(loading.locator('.st-skel--row')).toHaveCount(8)
      await shot(page, `app-${label}-loading`)
    }
    release()
    await page.unroute('**/api/v1/athletes/evaluateAthlete')

    // Failed, no earlier results: the empty state with Try again.
    await page.route('**/api/v1/athletes/evaluateAthlete', (route) => route.fulfill({ status: 500, json: {} }))
    await page.setViewportSize(DESK)
    await page.goto(`/standings?a=${mia.id}`)
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load the standings' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
    await shot(page, 'app-1440-failed')
    await page.unroute('**/api/v1/athletes/evaluateAthlete')

    // Profiles not ready (C2): "—" in "What counts most", the rest as usual.
    await page.route('**/api/v1/core/getSportCatalog', async (route) => {
      const response = await route.fetch({ url: `${API}/api/v1/core/getSportCatalog` })
      const body = await response.json() as Catalogue & { sports: (CatalogueRow & { uses: unknown; countsMost: unknown })[] }
      const strip = <T extends object>(r: T) => ({ ...r, uses: null, countsMost: null })
      await route.fulfill({ response, json: { ...body, profilesReady: false, sports: body.sports.map((s) => ({ ...strip(s), positions: s.positions.map(strip) })) } })
    })
    await page.goto(`/standings?a=${mia.id}`)
    await expect(rows(page)).toHaveCount(catalogue.total)
    expect(new Set(await page.locator('[data-slug] .st-c-im').allTextContents())).toEqual(new Set(['—']))
    await shot(page, 'app-1440-profiles-not-ready')
  })
})
