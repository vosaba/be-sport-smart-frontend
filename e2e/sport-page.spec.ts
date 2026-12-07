import { type APIRequestContext, type Browser, expect, type Locator, type Page, test } from '@playwright/test'

import { command, hasSeed, signIn, useLocalApi } from './seed'
import { mockAccount, parker, sidewaysScroll } from './support/mockAccount'

// G2-C6, the public sport page /sports/:sport and "Share sport page", in a real browser. The page is read as a guest in a
// fresh context (no cookies, no stored card) and signed in; the share flow starts from the seed parent's (Dana's) sport
// detail, read only. SPORT_SHOTS=<folder> also saves the screenshots for the design check.

const DESK = { width: 1440, height: 900 }
const PHONE = { width: 375, height: 812 }

async function shot(target: Page | Locator, name: string, fullPage = false) {
  const dir = process.env.SPORT_SHOTS
  if (!dir) return
  const page = 'goto' in target ? target : target.page()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(250)
  if ('goto' in target) await target.screenshot({ path: `${dir}/${name}.png`, fullPage })
  else await target.screenshot({ path: `${dir}/${name}.png` })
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

/** A visitor with nothing stored: the welcome sheet is answered, as a returning guest. */
async function freshGuest(browser: Browser, size = DESK) {
  const context = await browser.newContext({ viewport: size })
  await context.addInitScript(() => {
    localStorage.setItem('bss.guestCard.v1', JSON.stringify({ state: { welcomeSeen: true }, version: 1 }))
  })
  return { context, page: await context.newPage() }
}

const NAMES = /\b(Leo|Mia|Ava|Dana)\b/

test.describe('the public page, signed out', () => {
  for (const [slug, name] of [['volleyball', 'Volleyball'], ['football', 'Football'], ['team-handball', 'Team Handball']]) {
    test(`/sports/${slug} in a fresh context: about the sport only, with only the catalogue, measures and translations`, async ({ browser }) => {
      const { context, page } = await freshGuest(browser)
      const calls: string[] = []
      const errors: string[] = []
      page.on('request', (r) => { if (r.url().includes('/api/v1/')) calls.push(new URL(r.url()).pathname.replace(/^.*\/api\/v1\//, '')) })
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(`/sports/${slug}`)
      await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
      await expect(page.getByRole('heading', { level: 2, name: `What ${name} asks for` })).toBeVisible()
      await expect(page.locator('.sd-uses li').first()).toBeVisible()
      await expect(page.getByRole('link', { name: 'Start a free scorecard' })).toHaveAttribute('href', '/scorecard')
      await expect(page).toHaveTitle(`${name} · Be Sport Smart`)
      // No child, no card, no ranking.
      const content = page.locator('.sp-page')
      await expect(content).not.toContainText(/Plays|No\. \d+ of|score \d|Highlight|fill to sharpen|Not sure/)
      await expect(content).not.toContainText(NAMES)
      await expect(content.locator('.vh-rankchip, .vh-chip')).toHaveCount(0)
      await page.waitForLoadState('networkidle')
      expect(calls.filter((c) => /^athletes\/|evaluate|combineDay\//i.test(c))).toEqual([])
      expect(new Set(calls.filter((c) => c !== 'identity/getUserInfo'))).toEqual(new Set(['core/getSportCatalog', 'core/getAvailableMeasures']))
      expect(errors).toEqual([])
      await shot(page, `${slug}-1440`, true)
      await context.close()
    })
  }

  test('a group without a written description reads the generated sentence; positions come with their descriptions', async ({ browser }) => {
    const { context, page } = await freshGuest(browser)
    await page.goto('/sports/football')
    await expect(page.locator('.sp-intro')).toHaveText(/^On Be Sport Smart, Football is ranked by position: Quarterback, .* and Offensive Lineman\.$/)
    await expect(page.getByRole('heading', { level: 2, name: 'Positions' })).toBeVisible()
    await expect(page.locator('.sp-pos li').first()).toContainText('Quarterback')
    await context.close()
  })

  test('an unknown slug shows the 404; a position address goes to its sport', async ({ browser }) => {
    const { context, page } = await freshGuest(browser)
    await page.goto('/sports/curling')
    await expect(page.getByRole('heading', { name: 'This page didn\'t make the cut' })).toBeVisible()
    await expect(page).toHaveURL(/\/sports\/curling$/)
    await page.goto('/sports/volleyball-setter')
    await expect(page).toHaveURL(/\/sports\/volleyball$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Volleyball' })).toBeVisible()
    await page.goto('/sports/libero')
    await expect(page).toHaveURL(/\/sports\/volleyball$/)
    await context.close()
  })

  test('how to measure opens with the picture first; the video waits for a tap; keyboard and focus work', async ({ browser }) => {
    const { context, page } = await freshGuest(browser)
    await page.goto('/sports/volleyball')
    const how = page.getByRole('button', { name: 'How to measure Height' })
    await expect(how).toBeVisible()
    await how.focus()
    await expect(how).toBeFocused()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog', { name: 'How to measure: Height' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('img')).toBeVisible()
    await expect(dialog.locator('iframe')).toHaveCount(0)
    await shot(page, 'volleyball-howto-1440')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(how).toBeFocused()
    await context.close()
  })

  test('375: no sideways scroll, 44 px hit areas, the call to action under the sections', async ({ browser }) => {
    const { context, page } = await freshGuest(browser, PHONE)
    for (const slug of ['volleyball', 'football']) {
      await page.goto(`/sports/${slug}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.locator('.sd-uses li').first()).toBeVisible()
      expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
      await shot(page, `${slug}-375`, true)
    }
    await page.goto('/sports/volleyball')
    await expectHit(page.getByRole('button', { name: 'How to measure Height' }), 'how to measure')
    await expectHit(page.getByRole('link', { name: 'Start a free scorecard' }), 'call to action')
    await context.close()
  })
})

test.describe('signed in', () => {
  const { leo, mia, ava } = parker

  test('a mocked parent: the page names no athlete, "Open in standings" goes to the current athlete\'s panel, and nothing signs the account out', async ({ page }) => {
    await mockAccount(page, { kind: 'parent', athletes: [leo, mia, ava], selected: 'mia-id' })
    const calls: string[] = []
    page.on('request', (r) => { if (r.url().includes('/api/v1/')) calls.push(new URL(r.url()).pathname.replace(/^.*\/api\/v1\//, '')) })
    await page.setViewportSize(DESK)
    await page.goto('/sports/volleyball')
    await expect(page.getByRole('heading', { level: 1, name: 'Volleyball' })).toBeVisible()
    await expect(page.locator('.sp-page')).not.toContainText(NAMES)
    await expect(page.getByRole('link', { name: 'Start a free scorecard' })).toHaveCount(0)
    // The shell raises no athlete here (G1's tabs are still there to choose from).
    await expect(page.locator('[aria-current="true"]')).toHaveCount(0)
    await page.getByRole('link', { name: 'Open in standings' }).click()
    await expect(page).toHaveURL(/\/standings\/volleyball$/)
    await expect(page.getByRole('region', { name: 'Volleyball for Mia' })).toBeVisible()
    expect(calls.filter((c) => c === 'identity/signOut')).toEqual([])
  })
})

test.describe('seed parent (Dana), real API, read only', () => {
  test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')

  async function signInRetry(request: APIRequestContext) {
    try {
      await signIn(request, 'PARENT')
    } catch {
      await new Promise((r) => setTimeout(r, 1500))
      await signIn(request, 'PARENT')
    }
  }

  async function leoId(request: APIRequestContext): Promise<string> {
    const response = await command(request, 'athletes/getAthletes', {})
    expect(response.ok()).toBe(true)
    const body = (await response.json()) as { athletes: { athlete: { id: string; name: string } }[] }
    return body.athletes.find((a) => a.athlete.name === 'Leo')!.athlete.id
  }

  async function openLeo(page: Page, request: APIRequestContext, size = DESK) {
    await page.setViewportSize(size)
    await page.goto(`/standings/volleyball?a=${await leoId(request)}`)
    await expect(page.getByRole('heading', { name: 'Volleyball', exact: true }).first()).toBeVisible()
    const close = page.getByRole('status').getByRole('button', { name: 'Close' })
    await close.waitFor({ timeout: 3000 }).then(() => close.click({ timeout: 1500 }), () => undefined).catch(() => undefined)
  }

  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signInRetry(context.request)
  })

  test('1440: from Leo’s Volleyball, "Share sport page" copies /sports/volleyball, which opens in a private window without sign-in', async ({ page, context, browser, baseURL }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL })
    await openLeo(page, context.request)
    const region = page.getByRole('region', { name: 'Volleyball for Leo' })
    const share = region.getByRole('button', { name: 'Share sport page' })
    await expect(share).toBeVisible()
    await expect(region.getByTestId('sport-actions')).toContainText(`The shared page is ${new URL(baseURL!).host}/sports/volleyball: about the sport only. It never shows a child, a card or a ranking.`)
    await expectHit(share, 'share button')
    await region.getByTestId('sport-actions').scrollIntoViewIfNeeded()
    await shot(region, 'sport-detail-share-1440')
    // Keyboard: the button opens the dialog, focus goes in and Escape gives it back.
    await share.focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog', { name: 'Share the Volleyball page' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText('No names, no card, no ranking. Anyone with the link can read it without an account.')).toBeVisible()
    await shot(dialog, 'share-dialog-1440')
    await expectHit(dialog.getByRole('button', { name: 'Copy link' }), 'copy link')
    await dialog.getByRole('button', { name: 'Copy link' }).click()
    await expect(page.getByText('Link copied').first()).toBeVisible()
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied).toBe(`${new URL(baseURL!).origin}/sports/volleyball`)
    expect(copied).not.toMatch(/[?#=]|Leo|Mia|Ava/)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(share).toBeFocused()

    // A private window: no cookies, no sign-in.
    const { context: other, page: guest } = await freshGuest(browser)
    await guest.goto(copied)
    await expect(guest.getByRole('heading', { level: 1, name: 'Volleyball' })).toBeVisible()
    await expect(guest.getByRole('link', { name: 'Start a free scorecard' })).toBeVisible()
    await other.close()
  })

  test('the signed-in page names no athlete and "Open in standings" goes to the current athlete’s panel', async ({ page, context }) => {
    await page.setViewportSize(DESK)
    await page.goto(`/sports/volleyball?x=1`)
    await expect(page.getByRole('heading', { level: 1, name: 'Volleyball' })).toBeVisible()
    await expect(page.locator('.sp-page')).not.toContainText(NAMES)
    await expect(page.locator('[aria-current="true"]')).toHaveCount(0)
    await page.getByRole('link', { name: 'Open in standings' }).click()
    await expect(page).toHaveURL(/\/standings\/volleyball$/)
    await expect(page.getByRole('region', { name: /^Volleyball for / })).toBeVisible()
    void context
  })

  test('375: the phone sport page offers Share at the foot; navigator.share gets the title and the address, else a bottom sheet', async ({ page, context, baseURL }) => {
    await context.addInitScript(() => {
      (window as unknown as { __shared: unknown[] }).__shared = []
      if (!sessionStorage.getItem('nativeShare')) return
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: (data: unknown) => { (window as unknown as { __shared: unknown[] }).__shared.push(data); return Promise.resolve() },
      })
    })
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL })
    // Without navigator.share: the bottom sheet.
    await openLeo(page, context.request, PHONE)
    const share = page.getByRole('button', { name: 'Share sport page' })
    await expect(share).toBeVisible()
    await expectHit(share, 'share button')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'sport-detail-share-375')
    await share.click()
    const sheet = page.getByRole('dialog', { name: 'Share the Volleyball page' })
    await expect(sheet).toBeVisible()
    await expect(sheet.getByTestId('share-address')).toHaveText(`${new URL(baseURL!).origin}/sports/volleyball`)
    await expectHit(sheet.getByRole('button', { name: 'Copy link' }), 'copy link')
    await shot(page, 'share-sheet-375')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)

    // With navigator.share: used directly, no sheet.
    await page.evaluate(() => sessionStorage.setItem('nativeShare', '1'))
    await page.reload()
    await expect(page.getByRole('button', { name: 'Share sport page' })).toBeVisible()
    await page.getByRole('button', { name: 'Share sport page' }).click()
    await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared)).toEqual([
      { title: 'Volleyball · Be Sport Smart', url: `${new URL(baseURL!).origin}/sports/volleyball` },
    ])
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})
