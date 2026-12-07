import { expect, type Locator, type Page, test } from '@playwright/test'

import { command, hasSeed, signIn, useLocalApi } from './seed'
import { mockAccount, parker, sidewaysScroll } from './support/mockAccount'

// G1-C4, the Scorecard page, in a real browser.
// - Seed runs sign in as the seed parent (Dana) against the real API and only read: no reseed, no saves.
// - Combine Day states use the development-only status in localStorage (combineDayStatus.ts) until G5-C8.
// - "Not ranked yet" uses a mocked account whose evaluation gives every sport the same result (decision 15).
// SCORECARD_SHOTS=<folder> also saves the screenshots for the design check.

const DESK = { width: 1440, height: 900 }
const PHONE = { width: 375, height: 812 }
const DEV_STATUS_KEY = 'bss.dev.combineDayStatus'

async function shot(page: Page, name: string, fullPage = true) {
  const dir = process.env.SCORECARD_SHOTS
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage })
}

async function expectHit(locator: Locator, what: string) {
  const box = await locator.boundingBox()
  expect(box, what).not.toBeNull()
  expect(box!.width, `${what} width`).toBeGreaterThanOrEqual(44)
  expect(box!.height, `${what} height`).toBeGreaterThanOrEqual(44)
}

const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name: `${name}’s tryout scorecard` })

test.describe('seed parent, real API (read only)', () => {
  test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')

  let ids: Record<string, string> = {}

  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signIn(context.request, 'PARENT')
    const response = await command(context.request, 'athletes/getAthletes', {})
    expect(response.status()).toBe(200)
    const body = (await response.json()) as { athletes: { athlete: { id: string; name: string } }[] }
    ids = Object.fromEntries(body.athletes.map((a) => [a.athlete.name, a.athlete.id]))
  })

  async function open(page: Page, name: string, size = DESK, status?: object) {
    await page.setViewportSize(size)
    if (status) await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [DEV_STATUS_KEY, JSON.stringify(status)])
    await page.goto(`/scorecard?a=${ids[name]}`)
    await expect(page).toHaveURL(/\/scorecard$/)
    await expect(title(page, name)).toBeVisible()
    // The link switch says "Now showing …"; close it so the screenshots show the page.
    const close = page.getByRole('status').getByRole('button', { name: 'Close' })
    await close.waitFor({ timeout: 3000 }).then(() => close.click(), () => undefined)
  }

  // Mia has an open Combine Day request in the seed (G5-C8 reads it for real), so the "none" look is forced here with
  // the dev status override; the real statuses are in combine-day.spec.ts.
  const NONE = { state: 'none' }

  test('Mia, 1440: title, band with a real top 5 and her sharpness, S from her profile, T at a facility', async ({ page }) => {
    await open(page, 'Mia', DESK, NONE)
    await expect(page.getByRole('img', { name: /^Ranking sharpness \d+ out of 100/ })).toBeVisible()
    const tiles = page.getByRole('list', { name: 'Sports ranked for Mia. A lower score is a closer match.' }).getByRole('link')
    expect(await tiles.count()).toBeGreaterThanOrEqual(5)
    await expect(tiles.first()).toHaveAttribute('href', /^\/standings\/[a-z-]+$/)
    await expect(page.getByText('Standings · top 5 of 33')).toBeVisible()
    await expect(page.getByLabel('Age, 11, from Mia’s profile')).toBeVisible()
    await expect(page.getByLabel('Gender, Girl, from Mia’s profile')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Height, [\d.]+ cm, stamped$/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /measured at a facility$/ })).toHaveCount(3)
    await expect(page.getByRole('link', { name: 'Request one' })).toHaveAttribute('href', `/combine-day?a=${ids.Mia}`)
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-desk-1440-mia')
  })

  test('the facility slip\'s Combine Day button keeps its own colours (base link rule)', async ({ page }) => {
    await open(page, 'Mia', DESK, NONE)
    await page.getByRole('button', { name: 'Shuttle run, measured at a facility' }).click()
    const slip = page.getByRole('group', { name: 'Entry slip: Mia, Shuttle run' })
    const go = slip.getByRole('link', { name: 'Combine Day' })
    await expect(go).toHaveCSS('color', 'rgb(255, 252, 245)')
    await expect(go).toHaveCSS('text-decoration-line', 'none')
    const dir = process.env.NOTIFICATION_SHOTS
    if (dir) await slip.screenshot({ path: `${dir}/base-slip-facility-button.png` })
  })

  test('Leo and Ava render with their values; Leo plays volleyball', async ({ page }) => {
    await open(page, 'Leo')
    await expect(page.getByLabel('Age, 14, from Leo’s profile')).toBeVisible()
    await expect(page.getByLabel('Gender, Boy, from Leo’s profile')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Height, [\d.]+ cm, stamped$/ })).toBeVisible()
    await shot(page, 'app-desk-1440-leo')
    await open(page, 'Leo', PHONE)
    await shot(page, 'app-phone-375-leo', false)
    await open(page, 'Ava')
    await expect(page.getByLabel('Age, 9, from Ava’s profile')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Height, [\d.]+ cm, stamped$/ })).toBeVisible()
    await shot(page, 'app-desk-1440-ava')
    await open(page, 'Ava', PHONE)
    await shot(page, 'app-phone-375-ava', false)
  })

  test('a tab switches the card to Leo', async ({ page }) => {
    await open(page, 'Mia')
    await page.getByRole('navigation', { name: 'Athletes and family' }).getByRole('link', { name: /^Leo/ }).click()
    await expect(title(page, 'Leo')).toBeVisible()
  })

  test('Combine Day requested (5 Dec) and booked (Sat 13 Mar): the T column as the design draws it', async ({ page }) => {
    await open(page, 'Mia', DESK, { state: 'requested', requestedOn: '2026-12-05' })
    const t = page.getByRole('group', { name: 'Timed events · Requested' })
    await expect(t.getByRole('button', { name: 'Shuttle run, Combine Day requested on 5 December' })).toContainText('Requested · 5 Dec')
    await expect(t.getByText('Requested 5 Dec.')).toBeVisible()
    await shot(page, 'app-desk-1440-mia-requested')
    await page.setViewportSize(PHONE)
    await expect(page.getByTestId('sticky-strip')).toBeVisible()
    await expect(page.getByText('Requested', { exact: true })).toHaveCount(4) // the T count and three lines
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await shot(page, 'app-phone-375-mia-requested-end', false)
  })

  test('Combine Day booked', async ({ page }) => {
    await open(page, 'Mia', DESK, { state: 'confirmed', scheduledOn: '2027-03-13' })
    await expect(page.getByRole('group', { name: 'Timed events · Booked' }).getByText('Booked for Sat 13 Mar.')).toBeVisible()
    await shot(page, 'app-desk-1440-mia-booked')
    await page.setViewportSize(PHONE)
    await expect(page.getByText('Booked', { exact: true })).toHaveCount(4) // the T count and three lines
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await shot(page, 'app-phone-375-mia-booked-end', false)
  })

  for (const width of [375, 768, 1280]) {
    test(`no sideways scroll at ${width} px`, async ({ page }) => {
      await open(page, 'Mia', { width, height: 900 })
      expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
      await shot(page, `app-${width}-mia`)
    })
  }

  test('phone, 375: strip under the top bar while scrolling, 13 lines, hit areas', async ({ page }) => {
    await open(page, 'Mia', PHONE)
    const strip = page.getByTestId('sticky-strip')
    await expect(strip).toContainText('No. 1 so far')
    await expect(strip.getByRole('img', { name: /^Sharpness \d+ out of 100/ })).toBeVisible()
    await expect(page.locator('.sc-line')).toHaveCount(13)
    await expect(page.getByText('Ranking sharpness')).toHaveCount(0)
    await shot(page, 'app-phone-375-mia-top', false)

    await page.evaluate(() => window.scrollTo(0, 700))
    const barBox = await page.locator('.shell-mtop').boundingBox()
    const stripBox = await strip.boundingBox()
    expect(Math.round(barBox!.y), 'the top bar stays at the top').toBe(0)
    expect(Math.round(stripBox!.y), 'the strip sits right under it').toBe(Math.round(barBox!.height))
    await shot(page, 'app-phone-375-mia-scrolled', false)
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await shot(page, 'app-phone-375-mia-end', false)

    for (const line of await page.locator('button.sc-line').all()) await expectHit(line, (await line.getAttribute('aria-label')) ?? 'line')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
  })

  test('keyboard: boxes are reachable with Tab and show a focus ring', async ({ page }) => {
    await open(page, 'Mia')
    const height = page.getByRole('button', { name: /^Height, / })
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab')
      if (await height.evaluate((el) => el === document.activeElement)) break
    }
    await expect(height).toBeFocused()
    const outline = await height.evaluate((el) => getComputedStyle(el).outlineStyle + ' ' + getComputedStyle(el).outlineWidth)
    expect(outline).toBe('solid 3px')
    for (const b of await page.locator('button.sc-box').all()) await expectHit(b, 'box')
    for (const l of await page.locator('a.sc-tile, a.sc-all').all()) await expectHit(l, 'tile')
  })
})

test.describe('mocked account', () => {
  test('a fresh athlete (all results equal): not ranked yet, at 1440 and 375', async ({ page }) => {
    await page.setViewportSize(DESK)
    await mockAccount(page, { kind: 'parent', athletes: [parker.mia], selected: 'mia-id' })
    const names = ['volleyball', 'basketball', 'rowing', 'tennis', 'swimming', 'golf']
    await page.route('**/api/v1/athletes/evaluateAthlete', (route) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ athleteId: 'mia-id', sports: names.map((name) => ({ name, result: 0 })), metrics: [], sharpness: 14, profileWarnings: [] }),
    }))
    await page.route('**/api/v1/athletes/getAthleteValues', (route) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ athleteId: 'mia-id', history: null, latest: [
        { measure: 'age', value: '11', notation: null, measuredOn: null, source: 'Profile' },
        { measure: 'gender', value: 'Female', notation: null, measuredOn: null, source: 'Profile' },
      ] }),
    }))
    await page.goto('/scorecard')
    await expect(page.getByText('Fill a few more boxes to see Mia’s standings.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Height, empty' })).toContainText('Tap to fill')
    await expect(page.getByText('Projected height at 18 appears once Height is stamped.')).toBeVisible()
    await shot(page, 'app-desk-1440-fresh-not-ranked')
    await page.setViewportSize(PHONE)
    await expect(page.getByTestId('sticky-strip')).toContainText('No. 1 so far—')
    await shot(page, 'app-phone-375-fresh-not-ranked', false)
  })
})
