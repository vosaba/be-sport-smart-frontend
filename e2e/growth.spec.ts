import { expect, type Locator, type Page, test } from '@playwright/test'

import { API, command, hasSeed, reseed, signIn, useLocalApi } from './seed'

// G3-C3, the Growth page, in a real browser against the local API as the seed parent (Dana). Dates in the seed are
// relative to the seed day, so these check states, never dates or ages. Athletes are looked up by name (another run
// may reseed); sign-in is retried once.
// - "read only": no saves (counted), no reseed.
// - "saves": stamps heights through G1's entry slip, so it reseeds before and after.
// GROWTH_SHOTS=<folder> also saves the screenshots for the design check.

const DESK = { width: 1440, height: 900 }
const TABLET = { width: 900, height: 1000 }
const PHONE = { width: 375, height: 812 }
type Name = 'Leo' | 'Mia' | 'Ava'

test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')
test.describe.configure({ mode: 'serial' })

async function shot(target: Page | Locator, name: string, fullPage = false) {
  const dir = process.env.GROWTH_SHOTS
  if (!dir) return
  if ('goto' in target) await target.screenshot({ path: `${dir}/${name}.png`, fullPage })
  else await target.screenshot({ path: `${dir}/${name}.png` })
}

async function athleteIds(page: Page): Promise<Record<Name, string>> {
  const response = await command(page.context().request, 'athletes/getAthletes', {})
  expect(response.status()).toBe(200)
  const list = await response.json() as { athletes: { athlete: { id: string; name: string } }[] }
  return Object.fromEntries(list.athletes.map((a) => [a.athlete.name, a.athlete.id])) as Record<Name, string>
}

async function open(page: Page, ids: Record<Name, string>, name: Name, size = DESK) {
  await page.setViewportSize(size)
  await page.goto(`/growth?a=${ids[name]}`)
  await expect(page.getByRole('heading', { level: 1, name: `${name}’s growth` })).toBeVisible()
  await expect(page).toHaveURL(/\/growth$/)
  // The link switch says "Now showing …"; close it so the screenshots show the page.
  const close = page.getByRole('status').getByRole('button', { name: 'Close' })
  await close.waitFor({ timeout: 2500 }).then(() => close.click(), () => undefined)
  await page.evaluate(() => document.fonts.ready)
}

async function noSidewaysScroll(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }))
  expect(scroll).toBeLessThanOrEqual(client)
}

/** A control's hit area, the ::before layer included (MUI small buttons, link buttons). */
async function expectHitArea(locator: Locator, what: string) {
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

/** Scrolls so `target` sits just under the phone's top bar (the design's "Scrolled down"). */
async function scrollToTop(page: Page, target: Locator) {
  const top = await target.evaluate((el) => el.getBoundingClientRect().top + window.scrollY)
  await page.evaluate((y) => window.scrollTo(0, y), top - 64)
  await page.waitForTimeout(100)
}

const chart = (page: Page) => page.getByTestId('height-chart')
const marks = (page: Page, name: string) => chart(page).locator(`[data-mark="${name}"]`)
const logCount = (page: Page) => page.getByTestId('growth-log-count')
const bodyRows = (page: Page) => page.locator('table#heights tbody tr')

/** "9 y 8 m" → 116. */
const months = (age: string) => { const [, y, m] = /(\d+) y (\d+) m/.exec(age) ?? []; return Number(y) * 12 + Number(m) }

test.describe('read only', () => {
  let saves = 0
  let ids: Record<Name, string>

  test.beforeEach(async ({ context, page }) => {
    await useLocalApi(context)
    await signIn(context.request, 'PARENT').catch(() => signIn(context.request, 'PARENT'))
    ids = await athleteIds(page)
    saves = 0
    context.on('request', (request) => { if (request.url().includes('/athletes/saveAthleteValues')) saves++ })
  })

  test.afterEach(() => expect(saves).toBe(0))

  test('1440, Ava: three heights, line and path to 18, velocity by hand, "Time to measure again."', async ({ page }) => {
    await open(page, ids, 'Ava')
    await expect(page.getByTestId('growth-sub')).toHaveText(/^From her latest height and weight · \d+ \w{3} \d{4}$/)
    await expect(logCount(page)).toHaveText('3 on the card')
    await expect(bodyRows(page)).toHaveCount(4)
    await expect(bodyRows(page).first()).toContainText('Today, ')
    await expect(bodyRows(page).last()).toContainText('first height')
    await expect(page.getByTestId('growth-remeasure')).toHaveText('Time to measure again.')
    await expect(marks(page, 'dot')).toHaveCount(3)
    await expect(marks(page, 'line')).toHaveCount(1)
    await expect(marks(page, 'path')).toHaveCount(1)
    await expect(page.getByTestId('growth-numbers').locator('xpath=ancestor::*[contains(@class,"gc-over")]')).toHaveCount(1)
    await expect(page.getByTestId('growth-since')).toHaveText(/^Since \d+ \w{3}[+−]\d+\.\dcmthree heights in \w+ months?$/)
    await expect(page.getByTestId('growth-bmi-today')).toHaveText(/^Today\d+\.\d[\d.]+ kg at [\d.]+ cm$/)
    await expect(page.getByTestId('growth-bmi-at-18')).toHaveText(/^At 18Estimate\d+\.\don the usual path$/)

    // Velocity by hand: (height at 18 − latest height) / (18 − age at the latest height), one decimal.
    const evaluation = await (await command(page.context().request, 'athletes/evaluateAthlete', { athleteId: ids.Ava })).json() as { metrics: { name: string; result: number }[] }
    const at18 = evaluation.metrics.find((m) => m.name === 'height_at_18')!.result
    const latest = bodyRows(page).nth(1)
    const cm = Number((await latest.locator('td').nth(1).innerText()).replace(' cm', ''))
    const age = months(await latest.locator('td').nth(0).innerText())
    const byHand = Math.round(((at18 - cm) / (18 - age / 12)) * 10) / 10
    await expect(page.getByTestId('growth-velocity')).toHaveText(`Growth velocityEstimate${byHand.toFixed(1)}cm/yearaverage gain to 18`)
    await expect(page.getByTestId('growth-height-at-18')).toHaveText(`Projected height at 18Estimateabout${Math.round(at18)}cm`)
    await noSidewaysScroll(page)
    await page.mouse.move(0, 0)
    await shot(page, 'app-1440-ava-history', true)
  })

  test('1440: keyboard reaches every button and "Show as a table", which moves focus to the log', async ({ page }) => {
    await open(page, ids, 'Ava')
    await page.getByRole('heading', { level: 1 }).click()
    const reached = new Set<string>()
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab')
      const label = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null
        if (!el || !el.closest('.gr-page')) return null
        return `${el.tagName}:${el.getAttribute('aria-label') ?? el.textContent?.trim()}${el.closest('#heights') ? ' (log)' : ''}`
      })
      if (label) reached.add(label)
    }
    expect([...reached]).toEqual(expect.arrayContaining(['BUTTON:Add today’s height', 'A:Show as a table', 'BUTTON:Add today’s height (log)']))
    await page.getByRole('link', { name: 'Show as a table' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('#heights')).toBeFocused()
    await expect(page.getByRole('table', { name: 'Ava’s heights' })).toBeFocused()
  })

  test('1440, Mia: one height, the measure-again date, no path; Leo: his own heights only', async ({ page }) => {
    await open(page, ids, 'Mia')
    await expect(page.getByTestId('growth-sub')).toHaveText(/ · one height so far$/)
    await expect(page.getByTestId('height-chart-message')).toHaveText(/^Measure again around \d+ \w{3} to see the line\. .+ how she is growing\.$/)
    await expect(page.getByTestId('growth-since')).toHaveText(/—needs a second height$/)
    await expect(logCount(page)).toHaveText('1 on the card')
    await expect(bodyRows(page)).toHaveCount(2)
    await expect(marks(page, 'dot')).toHaveCount(1)
    await expect(marks(page, 'path')).toHaveCount(0)
    await expect(marks(page, 'end')).toHaveCount(1)
    await expect(page.getByTestId('growth-remeasure')).toHaveCount(0)
    await page.mouse.move(0, 0)
    await shot(page, 'app-1440-mia-one-height', true)

    // Leo, from his tab: the address stays /growth, and only his heights show.
    await page.getByRole('link', { name: /^Leo, \d+$/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Leo’s growth' })).toBeVisible()
    await expect(page).toHaveURL(/\/growth$/)
    await expect(logCount(page)).toHaveText('1 on the card')
    await expect(page.getByTestId('growth-sub')).toHaveText(/^From his latest height/)
    await shot(page, 'app-1440-leo', true)
  })

  test('900: the numbers above the chart, BMI and meaning side by side; nothing scrolls sideways', async ({ page }) => {
    await open(page, ids, 'Ava', TABLET)
    const numbers = page.getByTestId('growth-numbers')
    await expect(numbers.locator('xpath=ancestor::*[contains(@class,"gc-over")]')).toHaveCount(0)
    const n = await numbers.boundingBox()
    const c = await chart(page).boundingBox()
    expect(n!.y + n!.height).toBeLessThanOrEqual(c!.y)
    const bmi = await page.getByTestId('growth-bmi-today').boundingBox()
    const meaning = await page.getByTestId('growth-meaning').boundingBox()
    expect(Math.abs(bmi!.y - meaning!.y)).toBeLessThan(40)
    await noSidewaysScroll(page)
    await page.mouse.move(0, 0)
    await shot(page, 'app-900-ava', true)
  })

  for (const name of ['Ava', 'Mia'] as const) {
    test(`375, ${name}: the phone order, the list with its button, 44 px hit areas, nothing scrolls sideways`, async ({ page }) => {
      await open(page, ids, name, PHONE)
      await noSidewaysScroll(page)
      const top = async (id: string) => (await page.getByTestId(id).boundingBox())!.y
      expect(await top('growth-numbers')).toBeLessThan(await top('height-chart'))
      expect(await top('height-chart')).toBeLessThan((await page.locator('#heights').boundingBox())!.y)
      expect((await page.locator('#heights').boundingBox())!.y).toBeLessThan(await top('growth-bmi-today'))
      expect(await top('growth-bmi-today')).toBeLessThan(await top('growth-meaning'))
      await expect(page.getByTestId('growth-velocity')).toHaveText(/^VelocityEstimate/)
      const add = page.locator('#heights').getByRole('button', { name: 'Add today’s height' })
      await expectHitArea(add, 'add today’s height')
      await expect(page.locator('#heights li')).toHaveCount(name === 'Ava' ? 4 : 2)
      await shot(page, `app-375-${name.toLowerCase()}-1`)
      // Phone 2, "Scrolled down": the log at the top, then BMI and the meaning.
      await scrollToTop(page, page.locator('#heights').locator('xpath=ancestor::*[contains(@class,"vh-card")][1]'))
      await shot(page, `app-375-${name.toLowerCase()}-2`)
      await noSidewaysScroll(page)
    })
  }
})

test.describe('states the seed has no athlete for (answers edited in the browser, read only)', () => {
  let ids: Record<Name, string>

  test.beforeEach(async ({ context, page }) => {
    await useLocalApi(context)
    await signIn(context.request, 'PARENT').catch(() => signIn(context.request, 'PARENT'))
    ids = await athleteIds(page)
  })

  /** Drops `measures` from Ava's values and history, and `metrics` from her evaluation, before the page sees them. */
  async function without(page: Page, measures: string[], metrics: string[]) {
    // As useLocalApi does: the calls go to the local API (the Identity cookie is kept for localhost only).
    const local = (url: string) => { const u = new URL(url); return `${new URL(API).origin}${u.pathname}${u.search}` }
    await page.route('**/api/v1/athletes/getAthleteValues', async (route) => {
      const response = await route.fetch({ url: local(route.request().url()) })
      const body = await response.json() as { latest: { measure: string }[]; history: { measure: string }[] | null }
      body.latest = body.latest.filter((v) => !measures.includes(v.measure))
      if (body.history) body.history = body.history.filter((v) => !measures.includes(v.measure))
      await route.fulfill({ response, json: body })
    })
    await page.route('**/api/v1/athletes/evaluateAthlete', async (route) => {
      const response = await route.fetch({ url: local(route.request().url()) })
      const body = await response.json() as { metrics: { name: string; result: unknown }[] }
      body.metrics = body.metrics.map((m) => (metrics.includes(m.name) ? { ...m, result: 'NaN' } : m))
      await route.fulfill({ response, json: body })
    })
  }

  for (const [label, size] of [['1440', DESK], ['375', PHONE]] as const) {
    test(`${label}: no weight: BMI "needs weight" with "Add weight"`, async ({ page }) => {
      await without(page, ['weight'], ['bmi', 'bmi_at_18'])
      await open(page, ids, 'Ava', size)
      await expect(page.getByTestId('growth-bmi-today')).toHaveText(/^Today—needs weightAdd weight$/)
      await expectHitArea(page.getByRole('button', { name: 'Add weight' }), 'add weight')
      if (label === '1440') await expect(page.getByTestId('growth-weight-foot')).toHaveText('No weight yet. Weight is a box on the scorecard.')
      await noSidewaysScroll(page)
      await page.mouse.move(0, 0)
      await shot(page, `app-${label}-ava-no-weight`, label === '1440')
      if (label === '375') {
        await scrollToTop(page, page.locator('#heights').locator('xpath=ancestor::*[contains(@class,"vh-card")][1]'))
        await shot(page, 'app-375-ava-no-weight-2')
      }
    })

    test(`${label}: no height: the chart asks for one; numbers "—"`, async ({ page }) => {
      await without(page, ['height'], ['bmi', 'bmi_at_18', 'height_at_18'])
      await open(page, ids, 'Ava', size)
      await expect(page.getByTestId('growth-empty')).toContainText('Add Ava’s height to see the estimate at 18.')
      await expect(page.getByTestId('growth-height-at-18')).toHaveText(/—needs height$/)
      await expect(page.getByTestId('growth-bmi-today')).toHaveText(/^Today—needs height$/)
      await noSidewaysScroll(page)
      await page.mouse.move(0, 0)
      await shot(page, `app-${label}-ava-no-height`, label === '1440')
    })
  }
})

test.describe('saves (reseeds before and after)', () => {
  let ids: Record<Name, string>

  test.beforeAll(async ({ playwright }) => {
    const request = await playwright.request.newContext()
    await reseed(request)
    await request.dispose()
  })

  test.afterAll(async ({ playwright }) => {
    const request = await playwright.request.newContext()
    await reseed(request)
    await request.dispose()
  })

  test.beforeEach(async ({ context, page }) => {
    await useLocalApi(context)
    await signIn(context.request, 'PARENT').catch(() => signIn(context.request, 'PARENT'))
    ids = await athleteIds(page)
  })

  /** Stamps `cm` in the slip that "Add today’s height" opened (a centred sheet off the Scorecard). */
  async function stamp(page: Page, name: Name, cm: string) {
    const slip = page.getByRole('group', { name: `Entry slip: ${name}, Height` })
    await expect(slip).toBeVisible()
    await slip.getByRole('textbox', { name: 'Value in cm' }).fill(cm)
    const saved = page.waitForResponse((r) => r.url().includes('/athletes/saveAthleteValues'))
    await slip.getByRole('button', { name: 'Stamp it' }).click()
    expect((await saved).status()).toBe(200)
    await expect(slip).toBeHidden()
  }

  test('Ava, due: "Add today’s height" stamps a height; the chart and log update and stay after a reload', async ({ page }) => {
    await open(page, ids, 'Ava')
    await expect(page.getByTestId('growth-remeasure')).toHaveText('Time to measure again.')
    const latest = Number((await bodyRows(page).nth(1).locator('td').nth(1).innerText()).replace(' cm', ''))
    const next = String(Math.round((latest + 0.8) * 10) / 10)
    await page.getByTestId('growth-today-add').getByRole('button', { name: 'Add today’s height' }).click()
    await page.mouse.move(0, 0)
    await shot(page, 'app-1440-ava-slip-open')
    await stamp(page, 'Ava', next)

    const check = async () => {
      await expect(logCount(page)).toHaveText('4 on the card')
      await expect(page.getByTestId('growth-today-add')).toHaveCount(0)
      await expect(bodyRows(page).first()).toContainText(`${next} cm`)
      await expect(bodyRows(page).first().locator('th')).toHaveText(/^Today, /)
      await expect(marks(page, 'dot')).toHaveCount(4)
      await expect(page.getByTestId('growth-remeasure')).toHaveText(/^Measure again on \d+ \w{3}\.$/)
      await expect(page.getByTestId('growth-since')).toHaveText(/four heights in/)
    }
    await check()
    await page.mouse.move(0, 0)
    await shot(page, 'app-1440-ava-after-save', true)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Ava’s growth' })).toBeVisible()
    await check()
  })

  test('Mia, one height: a second height draws the line, fills "Since" and re-evaluates her results', async ({ page }) => {
    await open(page, ids, 'Mia')
    await expect(marks(page, 'line')).toHaveCount(0)
    const first = Number((await bodyRows(page).nth(1).locator('td').nth(1).innerText()).replace(' cm', ''))
    const evaluated = page.waitForRequest((r) => r.url().includes('/athletes/evaluateAthlete') && r.postDataJSON()?.athleteId === ids.Mia)
    await page.locator('.gr-head').getByRole('button', { name: 'Add today’s height' }).click()
    await stamp(page, 'Mia', String(first + 1))
    await evaluated
    await expect(logCount(page)).toHaveText('2 on the card')
    await expect(marks(page, 'line')).toHaveCount(1)
    await expect(marks(page, 'path')).toHaveCount(1)
    await expect(page.getByTestId('growth-since')).toHaveText(/^Since \d+ \w{3}\+1\.0cmtwo heights in \w+ months?$/)
    await expect(page.getByTestId('growth-sub')).not.toHaveText(/one height so far/)
    await page.mouse.move(0, 0)
    await shot(page, 'app-1440-mia-after-save', true)
  })
})
