import { type APIRequestContext, type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test'

import { command, hasSeed, signIn, useLocalApi } from './seed'
import { sidewaysScroll } from './support/mockAccount'

// G6-C7 in a real browser (design p14 B, the announcer strip): the 404 (guest and signed in), the offline strip over the
// Scorecard, a server error that keeps the last results, and the signed-out strip (no dialog). Signed-in parts run as the seed parent (Dana) against the
// shared API and are READ ONLY: no reseed, nothing saved (saveAthleteValues is answered in the browser with today's
// values, so the queue empties without writing), never signed out on the server (session expiry = clearing this
// context's cookies). Offline is context.setOffline() or page.route() aborting the API; the API is never stopped.
// G6C7_SHOTS=<folder> saves the screenshots for the design check (box 13).

const DESK = { width: 1440, height: 900 }
const PHONE = { width: 375, height: 812 }
const SAVE = '**/api/v1/athletes/saveAthleteValues'
const EVALUATE = '**/api/v1/athletes/evaluateAthlete'

async function shot(page: Page, name: string, fullPage = false) {
  const dir = process.env.G6C7_SHOTS
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage })
}

/** The hit area, counting a ::before layer that enlarges a smaller control (.vh-hit). */
async function expectHitArea(locator: Locator, what: string) {
  const size = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const before = getComputedStyle(el, '::before')
    const w = before.content !== 'none' ? parseFloat(before.width) || 0 : 0
    const h = before.content !== 'none' ? parseFloat(before.height) || 0 : 0
    return { width: Math.max(r.width, w), height: Math.max(r.height, h) }
  })
  expect(size.width, `${what} width`).toBeGreaterThanOrEqual(44)
  expect(size.height, `${what} height`).toBeGreaterThanOrEqual(44)
}

const notFound = (page: Page) => page.getByRole('heading', { level: 1, name: 'This page didn\'t make the cut' })
const ways = (page: Page) => page.getByRole('navigation', { name: 'Where to next' })
const banner = (page: Page) => page.getByText(/(What you stamp|Stamps) stay(s)? on this device\./)
const strip = (page: Page) => page.locator('.vh-strip-live')
const bar = (page: Page) => page.locator('.sc-savebar')

test.describe('404 as a guest', () => {
  for (const [label, size] of [['desk-1440', DESK], ['phone-375', PHONE]] as const) {
    test(`full screen, Home and Standings, keyboard and hit areas (${label})`, async ({ page }) => {
      await page.setViewportSize(size)
      await page.goto('/no-such-page')
      await expect(notFound(page)).toBeVisible()
      await expect(page).toHaveTitle('Page not found · Be Sport Smart')
      // No shell: no product nav, no tab bar.
      await expect(page.getByRole('navigation', { name: 'Product' })).toHaveCount(0)
      const links = ways(page).getByRole('link')
      await expect(links).toHaveText(['Home', 'Standings'])
      await expect(links.nth(0)).toHaveAttribute('href', '/')
      await expect(links.nth(1)).toHaveAttribute('href', '/standings')
      // A MUI button rendered as a link keeps its own text colour (navy on gold), not the link blue.
      await expect(links.nth(0)).toHaveCSS('color', 'rgb(20, 33, 61)')
      await expect(links.nth(0)).toHaveCSS('text-decoration-line', 'none')
      for (let i = 0; i < 2; i++) await expectHitArea(links.nth(i), `link ${i}`)
      await expectHitArea(page.getByRole('link', { name: 'Be Sport Smart' }), 'logo')
      expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
      // Keyboard: logo, Sign in, Create free account, Home, Standings.
      await page.keyboard.press('Tab')
      await expect(page.getByRole('link', { name: 'Be Sport Smart' })).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(page.getByRole('link', { name: 'Sign in' })).toBeFocused()
      await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
      await page.keyboard.press('Tab')
      await expect(page.getByRole('link', { name: 'Create free account' })).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(links.nth(0)).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(links.nth(1)).toBeFocused()
      await shot(page, `404-guest-${label}`, true)
      await page.keyboard.press('Enter')
      await expect(page).toHaveURL(/\/standings$/)
    })
  }

  test('offline: the banner on the full-screen 404', async ({ page, context }) => {
    await page.goto('/no-such-page')
    await expect(notFound(page)).toBeVisible()
    await context.setOffline(true)
    await expect(banner(page)).toBeVisible()
    await context.setOffline(false)
    await expect(banner(page)).toBeHidden()
  })
})

// ---------------------------------------------------------------------------------------------------- signed in

async function signInRetry(request: APIRequestContext) {
  try {
    await signIn(request, 'PARENT')
  } catch {
    await new Promise((r) => setTimeout(r, 1500))
    await signIn(request, 'PARENT')
  }
}

type AthleteSummary = { athlete: { id: string; name: string } }
type Latest = { latest: { measure: string; value: string | null }[] }

async function athleteId(context: BrowserContext, name: string): Promise<string> {
  const response = await command(context.request, 'athletes/getAthletes', {})
  expect(response.ok()).toBe(true)
  const body = await response.json() as { athletes: AthleteSummary[] }
  const found = body.athletes.find((a) => a.athlete.name === name)
  if (!found) throw new Error(`No seed athlete ${name}`)
  return found.athlete.id
}

/** Answers saveAthleteValues in the browser with the athlete's stored values: the app sees a save, nothing is written. */
async function fakeSaves(page: Page, saves: unknown[]) {
  await page.route(SAVE, async (route) => {
    const body = route.request().postDataJSON() as { athleteId: string }
    saves.push(route.request().postDataJSON())
    const real = await command(page.context().request, 'athletes/getAthleteValues', { athleteId: body.athleteId })
    await route.fulfill({ status: 200, contentType: 'application/json', body: await real.text() })
  })
}

async function openScorecard(page: Page, id: string, size = DESK) {
  await page.setViewportSize(size)
  await page.goto(`/scorecard?a=${id}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Mia’s tryout scorecard' })).toBeVisible()
  await expect(page).toHaveURL(/\/scorecard$/)
  const close = page.getByRole('status').getByRole('button', { name: 'Close' })
  await close.waitFor({ timeout: 2500 }).then(() => close.click(), () => undefined)
}

/** Stamps Mia's height one more than her last (so "Right child?" stays quiet). */
async function stampHeight(page: Page, context: BrowserContext, id: string, beforeStamp?: () => Promise<void>) {
  const latest = await (await command(context.request, 'athletes/getAthleteValues', { athleteId: id })).json() as Latest
  const height = Number(latest.latest.find((v) => v.measure === 'height')?.value ?? '149')
  const value = String(Number.isFinite(height) ? height + 1 : 150)
  await beforeStamp?.()
  await page.getByRole('button', { name: /^Height, / }).first().click()
  const slip = page.getByRole('group', { name: 'Entry slip: Mia, Height' })
  await slip.getByRole('textbox', { name: /^Value in / }).fill(value)
  await slip.getByRole('button', { name: 'Stamp it', exact: true }).click()
  return value
}

test.describe('signed in as the seed parent (read only)', () => {
  test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')
  let mia = ''

  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signInRetry(context.request)
    mia = await athleteId(context, 'Mia')
  })

  for (const [label, size] of [['desk-1440', DESK], ['phone-375', PHONE]] as const) {
    test(`404 inside the shell: back to the current athlete's scorecard and Standings (${label})`, async ({ page }) => {
      await page.setViewportSize(size)
      await page.goto(`/scorecard?a=${mia}`)
      await expect(page.getByRole('heading', { level: 1, name: 'Mia’s tryout scorecard' })).toBeVisible()
      await page.goto('/no-such-page')
      await expect(notFound(page)).toBeVisible()
      const links = ways(page).getByRole('link')
      await expect(links).toHaveText(['Back to Mia’s scorecard', 'Standings'])
      // Inside the shell: the product nav (the bar on the desktop, the bottom tabs on a phone).
      await expect(page.getByRole('navigation', { name: 'Product' })).toHaveCount(1)
      for (let i = 0; i < 2; i++) await expectHitArea(links.nth(i), `link ${i}`)
      expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
      await links.nth(0).focus()
      await expect(links.nth(0)).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(links.nth(1)).toBeFocused()
      await shot(page, `404-signed-in-${label}`, true)
      await links.nth(0).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Mia’s tryout scorecard' })).toBeVisible()
    })
  }

  for (const [label, size] of [['desk-1440', DESK], ['phone-375', PHONE]] as const) {
    test(`offline banner over the Scorecard; a stamp kept offline is sent when the connection is back (${label})`, async ({ page, context }) => {
      const saves: unknown[] = []
      await openScorecard(page, mia, size)
      // Offline, a save gets no answer (nothing is written, nothing is faked); once back, saves are answered with the stored values.
      await page.route(SAVE, (route) => route.abort('internetdisconnected'))
      await context.setOffline(true)
      await expect(banner(page)).toBeVisible()
      await expect(strip(page)).toContainText(size === PHONE ? 'Offline. Stamps stay on this device.' : 'You’re offline. What you stamp stays on this device.')
      await expect(strip(page).getByRole('button', { name: 'Retry' })).toBeVisible()
      await expectHitArea(strip(page).getByRole('button', { name: 'Retry' }), 'strip Retry')
      const value = await stampHeight(page, context, mia)
      await expect(bar(page)).toContainText('Couldn’t save. The last stamp is kept on this device and nothing is lost.')
      // One "offline" line on the page: the banner's.
      await expect(bar(page)).not.toContainText('offline')
      expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
      await page.evaluate(() => window.scrollTo(0, 0))
      await shot(page, `offline-scorecard-${label}`)
      await bar(page).scrollIntoViewIfNeeded()
      await shot(page, `offline-scorecard-savebar-${label}`)
      await expectHitArea(bar(page).getByRole('button', { name: 'Retry' }), 'Retry')

      await page.unroute(SAVE)
      await fakeSaves(page, saves)
      await context.setOffline(false)
      await expect(banner(page)).toBeHidden()
      await expect.poll(() => saves.length).toBeGreaterThan(0)
      expect(saves[saves.length - 1]).toMatchObject({ athleteId: mia, values: [{ measure: 'height', value }] })
      await expect(bar(page)).not.toContainText('kept on this device')
      await page.unrouteAll({ behavior: 'wait' })
    })
  }

  test('the server can\'t be reached (API aborted, browser online): banner, then it hides when the server answers again', async ({ page }) => {
    await openScorecard(page, mia)
    await page.route('**/api/v1/**', (route) => route.abort('connectionrefused'))
    // Any call that isn't cached: another athlete's tab asks the API for her card.
    await page.getByRole('link', { name: /^Ava/ }).click()
    await expect(banner(page)).toBeVisible()
    await page.unroute('**/api/v1/**')
    // The probe asks again after 5 s.
    await expect(banner(page)).toBeHidden({ timeout: 15_000 })
  })

  test('server error: a 500 on the evaluation shows the short message and keeps the last results', async ({ page, context }) => {
    const saves: unknown[] = []
    await fakeSaves(page, saves)
    await openScorecard(page, mia)
    const tiles = page.getByRole('list', { name: /^Sports ranked for Mia/ })
    await expect(tiles).toBeVisible()
    const before = await tiles.getByRole('listitem').allTextContents()
    await page.route(EVALUATE, (route) => route.fulfill({
      status: 500, contentType: 'application/json',
      body: JSON.stringify({ errorCode: 'InternalError', errorMessage: 'System.InvalidOperationException: boom', detail: 'at Bss.Core…' }),
    }))
    await stampHeight(page, context, mia)
    // p14 B: the strip, under the athlete tabs, with Retry; the last results stay.
    await expect(strip(page)).toContainText('Couldn’t refresh the results. These are the last ones we had.')
    await expect(strip(page).getByRole('button', { name: 'Retry' })).toBeVisible()
    await expect(page.locator('body')).not.toContainText('InvalidOperationException')
    expect(await tiles.getByRole('listitem').allTextContents()).toEqual(before)
    await shot(page, 'server-error-scorecard-desk-1440')
    await page.setViewportSize(PHONE)
    await expect(page.getByRole('heading', { level: 1, name: 'Mia’s tryout scorecard' })).toBeVisible()
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
  })

  test('server error at 375: the short message on the phone layout', async ({ page, context }) => {
    const saves: unknown[] = []
    await fakeSaves(page, saves)
    await openScorecard(page, mia, PHONE)
    await page.route(EVALUATE, (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"errorCode":"InternalError","detail":"stack"}' }))
    await stampHeight(page, context, mia)
    await expect(strip(page)).toContainText('Couldn’t refresh the results.')
    await expect(page.locator('body')).not.toContainText('stack')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'server-error-scorecard-phone-375')
  })

  for (const [label, size] of [['desk-1440', DESK], ['phone-375', PHONE]] as const) {
    test(`session expired: the strip (no dialog), the stamp kept; Sign in → /sign-in?reason=expired&next=/scorecard (${label})`, async ({ page, context }) => {
      await openScorecard(page, mia, size)
      // The session runs out: this browser's cookie goes (Dana stays signed in on the server).
      const value = await stampHeight(page, context, mia, async () => { await context.clearCookies() })
      await expect(strip(page)).toContainText(size === PHONE
        ? 'Signed out. Your stamps are kept.'
        : 'You’ve been signed out. Sign in to carry on; what you stamped is kept on this device.')
      await expect(page.getByRole('alertdialog')).toHaveCount(0)
      const kept = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('bss.pendingStamps.')).map((k) => localStorage.getItem(k)).join())
      expect(kept).toContain(`"value":"${value}"`)
      const signInButton = strip(page).getByRole('button', { name: 'Sign in' })
      await expectHitArea(signInButton, 'Sign in')
      expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
      await shot(page, `session-expired-${label}`)
      await signInButton.focus()
      await page.keyboard.press('Enter')
      await expect(page).toHaveURL(/\/sign-in\?reason=expired&next=%2Fscorecard$/)
      await expect(strip(page)).toBeEmpty()
      // This context's stamp stays in Dana's key; drop it so nothing is sent later from this browser.
      await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('bss.pendingStamps.')).forEach((k) => localStorage.removeItem(k)))
    })
  }
})
