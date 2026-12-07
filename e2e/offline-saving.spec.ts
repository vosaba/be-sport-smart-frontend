import { expect, type Locator, type Page, test } from '@playwright/test'

import { API, command, hasSeed, reseed, type SeedIds, signIn, useLocalApi } from './seed'
import { sidewaysScroll } from './support/mockAccount'

// G1-C6 in a real browser against the local API as the seed parent (Dana): "Right child?", stamps kept on this device
// when the network or the server fails, the red save bar, and a switch that closes the slip. These tests SAVE values,
// so the file reseeds before it starts and again when it ends. Offline is Playwright's context.setOffline() or a route
// that aborts or answers the save call; the shared API is never stopped.
// G1C6_SHOTS=<folder> also saves the screenshots for the design check.

const DESK = { width: 1440, height: 900 }
const PHONE = { width: 375, height: 812 }
const SAVE = '**/api/v1/athletes/saveAthleteValues'

test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')
test.describe.configure({ mode: 'serial' })

let seed: SeedIds

test.beforeAll(async ({ playwright }) => {
  const request = await playwright.request.newContext()
  seed = await reseed(request)
  await request.dispose()
})

test.afterAll(async ({ playwright }) => {
  const request = await playwright.request.newContext()
  await reseed(request)
  await request.dispose()
})

async function shot(target: Page | Locator, name: string, fullPage = false) {
  const dir = process.env.G1C6_SHOTS
  if (!dir) return
  if ('goto' in target) await target.screenshot({ path: `${dir}/${name}.png`, fullPage })
  else await target.screenshot({ path: `${dir}/${name}.png` })
}

/** The hit area of a control drawn smaller, enlarged by a ::before layer (.vh-hit, MUI small buttons). */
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

async function settled(sheet: Locator) {
  await expect(sheet).toBeInViewport()
  await sheet.evaluate((el) => Promise.all(document.getAnimations().filter((a) => {
    const target = (a.effect as KeyframeEffect | null)?.target
    return target instanceof Node && (target.contains(el) || el.contains(target))
  }).map((a) => a.finished)))
}

const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name: `${name}’s tryout scorecard` })
const slip = (page: Page, name = 'Entry slip: Mia, Height') => page.getByRole('group', { name })
const bar = (page: Page) => page.locator('.sc-savebar')

async function open(page: Page, name: 'Mia' | 'Leo' | 'Ava', size = DESK) {
  await page.setViewportSize(size)
  await page.goto(`/scorecard?a=${seed.athletes[name]}`)
  await expect(title(page, name)).toBeVisible()
  const close = page.getByRole('status').getByRole('button', { name: 'Close' })
  await close.waitFor({ timeout: 2500 }).then(() => close.click(), () => undefined)
}

/** Opens a box's slip, types a value and presses Stamp it. */
async function stamp(page: Page, box: RegExp, slipName: string, value: string) {
  await page.getByRole('button', { name: box }).click()
  const s = slip(page, slipName)
  const input = s.getByRole('textbox', { name: /^Value in / })
  await input.fill(value)
  await s.getByRole('button', { name: 'Stamp it', exact: true }).click()
  return s
}

async function latestOf(page: Page, athlete: 'Mia' | 'Leo' | 'Ava'): Promise<Record<string, string | null>> {
  const body = await (await command(page.context().request, 'athletes/getAthleteValues', { athleteId: seed.athletes[athlete] })).json() as { latest: { measure: string; value: string | null; notation: string | null }[] }
  return Object.fromEntries(body.latest.map((v) => [v.measure, v.value ?? v.notation]))
}

test.describe('seed parent, real API', () => {
  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signIn(context.request, 'PARENT')
  })

  test('acceptance: 136 for Mia’s height shows the check in the tray; "No, switch athlete" saves nothing and focuses the tabs', async ({ page }) => {
    let saves = 0
    page.on('request', (r) => { if (r.url().includes('saveAthleteValues')) saves++ })
    await open(page, 'Mia')
    const s = await stamp(page, /^Height, 148 cm/, 'Entry slip: Mia, Height', '136')
    const check = s.getByRole('alert')
    await expect(check).toContainText('Right child?')
    await expect(check).toContainText('Mia’s last height was 148 cm. 136 cm is 12 cm less, and kids don’t shrink. Is this box for Mia?')
    await expect(check).toBeFocused()
    await expect(s.getByRole('button', { name: 'Stamp it', exact: true })).toBeDisabled()
    // The tray's third column, beside the field.
    expect(await check.evaluate((el) => !!el.closest('.es-aside'))).toBe(true)
    // Keyboard: from the check, Tab reaches Yes, then No.
    await page.keyboard.press('Tab')
    await expect(check.getByRole('button', { name: 'Yes, stamp it for Mia' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(check.getByRole('button', { name: 'No, switch athlete' })).toBeFocused()
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await page.mouse.move(0, 0)
    await shot(s, 'app-desk-1440-right-child-shrink')
    await shot(page, 'app-desk-1440-right-child-page', true)

    await page.keyboard.press('Enter')
    await expect(s).toBeHidden()
    await expect(page.getByRole('navigation', { name: 'Athletes and family' }).getByRole('link', { name: 'Leo, 14' })).toBeFocused()
    expect(saves).toBe(0)
    expect((await latestOf(page, 'Mia')).height).toBe('148')
  })

  test('every verdict kind: tooFast, bigChange, wingVsHeight, outsideAgeRange (1440 tray)', async ({ page }) => {
    await open(page, 'Mia')
    let s = await stamp(page, /^Height, 148 cm/, 'Entry slip: Mia, Height', '170')
    await expect(s.getByRole('alert')).toContainText(/^Right child\?Mia’s last height was 148 cm on \d+ \w+\. 170 cm is 22 cm more since then\. Is this box for Mia\?/)
    await page.mouse.move(0, 0)
    await shot(s, 'app-desk-1440-right-child-tooFast')

    s = await stamp(page, /^Weight, 38 kg/, 'Entry slip: Mia, Weight', '50')
    await expect(s.getByRole('alert')).toContainText(/Mia’s last weight was 38 kg on \d+ \w+\. 50 kg is a big change since then\. Is this box for Mia\?/)
    await page.mouse.move(0, 0)
    await shot(s, 'app-desk-1440-right-child-bigChange')

    await open(page, 'Ava')
    s = await stamp(page, /^Wing span, marked not sure/, 'Entry slip: Ava, Wing span', '160')
    await expect(s.getByRole('alert')).toContainText('Ava’s height is 135.2 cm. A wing span of 160 cm is 24.8 cm away from it. Is this box for Ava?')
    await page.mouse.move(0, 0)
    await shot(s, 'app-desk-1440-right-child-wingVsHeight')

    // No height on the card (the values answer without it, for this test only): the age table applies.
    await page.route('**/api/v1/athletes/getAthleteValues', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      // As useLocalApi does: the API at localhost, with this context's cookie.
      const response = await route.fetch({ url: `${API}${new URL(route.request().url()).pathname}` })
      const body = await response.json() as { latest: { measure: string }[] }
      body.latest = body.latest.filter((v) => v.measure !== 'height')
      await route.fulfill({ response, json: body })
    })
    await open(page, 'Mia')
    s = await stamp(page, /^Height, empty/, 'Entry slip: Mia, Height', '175')
    await expect(s.getByRole('alert')).toContainText('175 cm is unusual for an 11-year-old. Is this box for Mia?')
    await page.mouse.move(0, 0)
    await shot(s, 'app-desk-1440-right-child-outsideAgeRange')
    await page.unroute('**/api/v1/athletes/getAthleteValues')
  })

  test('375: the check sits above the actions in the sheet; hit areas; "Yes, stamp it for Mia" saves', async ({ page }) => {
    await open(page, 'Mia', PHONE)
    const s = await stamp(page, /^Height, 148 cm/, 'Entry slip: Mia, Height', '136')
    const check = s.getByRole('alert')
    await expect(check).toContainText('Is this box for Mia?')
    const [checkBox, actsBox] = await Promise.all([check.boundingBox(), s.locator('.es-acts').boundingBox()])
    expect(checkBox!.y + checkBox!.height).toBeLessThanOrEqual(actsBox!.y)
    await expectHitArea(check.getByRole('button', { name: 'Yes, stamp it for Mia' }), 'yes')
    await expectHitArea(check.getByRole('button', { name: 'No, switch athlete' }), 'no')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await settled(page.getByRole('dialog', { name: 'Entry slip: Mia, Height' }))
    await shot(page, 'app-phone-375-right-child')

    await check.getByRole('button', { name: 'Yes, stamp it for Mia' }).click()
    await expect(s).toBeHidden()
    await expect(page.getByRole('button', { name: 'Height, 136 cm, stamped' })).toBeVisible()
    expect((await latestOf(page, 'Mia')).height).toBe('136')
  })

  test('375: "No, switch athlete" puts focus on the first avatar', async ({ page }) => {
    await open(page, 'Mia', PHONE)
    const s = await stamp(page, /^Height, /, 'Entry slip: Mia, Height', '200')
    await s.getByRole('alert').getByRole('button', { name: 'No, switch athlete' }).click()
    await expect(s).toBeHidden()
    await expect(page.getByRole('button', { name: /^Switch to / }).first()).toBeFocused()
  })

  test('the brief’s check: go offline, stamp, come back; the stamp is sent by itself and is there after a reload', async ({ page, context }) => {
    await open(page, 'Leo')
    // useLocalApi answers the app's API calls from the test process, which context.setOffline() doesn't reach, so the
    // API calls are cut too while the browser is offline (navigator.onLine false, then the `online` event).
    let offline = true
    await page.route('**/api/**', (route) => (offline ? route.abort('internetdisconnected') : route.fallback()))
    await context.setOffline(true)
    await stamp(page, /^Weight, 58 kg/, 'Entry slip: Leo, Weight', '59')
    // The announcer strip says "You’re offline" (G6-C7), so the bar only says what happened to the stamp.
    await expect(bar(page)).toContainText('Couldn’t save. The last stamp is kept on this device and nothing is lost.')
    await expect(page.getByRole('button', { name: 'Weight, 59 kg, stamped, not saved yet' })).toBeVisible()
    offline = false
    await context.setOffline(false)
    // The browser's `online` event sends it.
    await expect(page.getByRole('button', { name: 'Weight, 59 kg, stamped' })).toBeVisible()
    await expect(bar(page)).toContainText('Saved to Leo’s card')
    await page.reload()
    await expect(title(page, 'Leo')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Weight, 59 kg, stamped' })).toBeVisible()
    expect((await latestOf(page, 'Leo')).weight).toBe('59')
  })

  test('acceptance: offline, stamp two boxes, the red bar; reload keeps them; online, Retry → both saved', async ({ page }) => {
    await open(page, 'Mia')
    // The save call can't get through (the page itself still loads, so a reload is possible).
    await page.route(SAVE, (route) => route.abort('internetdisconnected'))
    await stamp(page, /^Weight, /, 'Entry slip: Mia, Weight', '39')
    await stamp(page, /^Long jump, /, 'Entry slip: Mia, Long jump', '165')
    await expect(bar(page)).toContainText('Couldn’t save. The last 2 stamps are kept on this device and nothing is lost.')
    await expect(bar(page)).toHaveAttribute('role', 'alert')
    const weight = page.getByRole('button', { name: 'Weight, 39 kg, stamped, not saved yet' })
    await expect(weight).toBeVisible()
    await expect(page.getByRole('button', { name: 'Long jump, 165 cm, stamped, not saved yet' })).toBeVisible()
    await page.mouse.move(0, 0)
    await shot(page, 'app-desk-1440-offline-page', true)
    await shot(bar(page), 'app-desk-1440-savebar-offline')
    await shot(page.locator('.sc-card'), 'app-desk-1440-card-pending')
    await shot(weight, 'app-desk-1440-box-pending')

    await page.reload()
    await expect(title(page, 'Mia')).toBeVisible()
    await expect(bar(page)).toContainText('The last 2 stamps are kept on this device')
    await expect(weight).toBeVisible()

    await page.setViewportSize(PHONE)
    await expect(page.locator('.sc-phone .sc-savebar')).toContainText('The last 2 stamps')
    await expect(page.getByRole('button', { name: 'Weight, 39 kg, stamped, not saved yet' })).toBeVisible()
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await expectHitArea(bar(page).getByRole('button', { name: 'Retry' }), 'retry')
    await page.getByRole('button', { name: 'Weight, 39 kg, stamped, not saved yet' }).scrollIntoViewIfNeeded()
    await shot(page, 'app-phone-375-offline-lines')
    await bar(page).scrollIntoViewIfNeeded()
    await shot(page, 'app-phone-375-offline-end')
    await page.setViewportSize(DESK)

    await page.unroute(SAVE)
    await bar(page).getByRole('button', { name: 'Retry' }).click()
    await expect(bar(page)).toContainText('Saved to Mia’s card')
    await expect(page.getByRole('button', { name: 'Weight, 39 kg, stamped' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Long jump, 165 cm, stamped' })).toBeVisible()
    const latest = await latestOf(page, 'Mia')
    expect([latest.weight, latest.long_jump]).toEqual(['39', '165'])
  })

  test('the other bars: server error (Retry), rate limited (saves by itself), signed out (Sign in); 1440 and 375', async ({ page }) => {
    await open(page, 'Ava')
    const answer = { status: 500, headers: {} as Record<string, string> }
    await page.route(SAVE, (route) => route.fulfill({ status: answer.status, headers: answer.headers, json: {} }))

    await stamp(page, /^Weight, /, 'Entry slip: Ava, Weight', '31')
    await expect(bar(page)).toContainText('Couldn’t save. The server didn’t answer. The last stamp is kept on this device.')
    await expect(bar(page).getByRole('button', { name: 'Retry' })).toBeVisible()
    await page.mouse.move(0, 0)
    await shot(bar(page), 'app-desk-1440-savebar-server')

    answer.status = 429
    answer.headers = { 'retry-after': '600' }
    await bar(page).getByRole('button', { name: 'Retry' }).click()
    await expect(bar(page)).toContainText('Saving is paused for a moment. The last stamp is kept on this device and saves by itself.')
    await expect(bar(page).getByRole('button')).toHaveCount(0)
    await shot(bar(page), 'app-desk-1440-savebar-rateLimited')

    // A 401 on the save while signed in is a session that ran out (G6-C7): the app signs out on this device, the kept
    // stamp stays in the parent's key, and the announcer strip says so with Sign in (no dialog).
    answer.status = 401
    answer.headers = {}
    await page.reload()
    const strip = page.locator('.vh-strip-live')
    await expect(strip).toContainText('You’ve been signed out. Sign in to carry on; what you stamped is kept on this device.')
    await shot(strip, 'app-desk-1440-strip-signed-out')
    await page.setViewportSize(PHONE)
    await expect(strip).toContainText('Signed out. Your stamps are kept.')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await expectHitArea(strip.getByRole('button', { name: 'Sign in' }), 'sign in')
    await shot(strip, 'app-phone-375-strip-signed-out')

    // "Sign in" opens the sign-in page; signed in again (through the API: nobody types the seed password), the app
    // starts and sends the kept stamp.
    await page.unroute(SAVE)
    await strip.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/sign-in\?reason=expired&next=%2Fscorecard/)
    await signIn(page.context().request, 'PARENT')
    await page.goto('/scorecard')
    await expect(page.getByRole('button', { name: 'Weight, 31 kg, stamped' })).toBeVisible()
    await expect.poll(async () => (await latestOf(page, 'Ava')).weight).toBe('31')
  })

  test('switching with an open slip: the slip closes and the toast says so (tab at 1440, avatar at 375)', async ({ page }) => {
    await open(page, 'Mia')
    await page.getByRole('button', { name: /^Height, / }).click()
    await slip(page).getByRole('textbox', { name: 'Value in cm' }).fill('150')
    await page.getByRole('navigation', { name: 'Athletes and family' }).getByRole('link', { name: 'Leo, 14' }).click()
    await expect(title(page, 'Leo')).toBeVisible()
    await expect(slip(page)).toBeHidden()
    const toast = page.getByRole('status').filter({ hasText: 'Now showing Leo' })
    await expect(toast).toContainText('Mia’s open slip was closed. Nothing was stamped.')
    await page.mouse.move(0, 0)
    await shot(page, 'app-desk-1440-switch-toast')
    await shot(toast, 'app-desk-1440-switch-toast-card')
    expect((await latestOf(page, 'Mia')).height).not.toBe('150')

    await open(page, 'Mia', PHONE)
    await page.getByRole('button', { name: /^Height, / }).click()
    await expect(page.getByRole('dialog', { name: 'Entry slip: Mia, Height' })).toBeVisible()
    await page.getByRole('dialog').press('Escape')
    await page.getByRole('button', { name: /^Height, / }).click()
    await settled(page.getByRole('dialog', { name: 'Entry slip: Mia, Height' }))
    // The sheet's backdrop covers the top bar, so a phone switch with the sheet open comes from a link or a
    // notification; the avatar's own click stands in for it here (the sheet hides the bar from the a11y tree).
    await page.locator('button[aria-label="Switch to Leo"]').dispatchEvent('click')
    await expect(page.getByRole('dialog', { name: 'Entry slip: Mia, Height' })).toBeHidden()
    const phoneToast = page.getByRole('status').filter({ hasText: 'Now showing Leo' })
    await expect(title(page, 'Leo')).toBeVisible()
    await expect(phoneToast).toContainText('Mia’s open slip was closed. Nothing was stamped.')
    await expectHitArea(phoneToast.getByRole('button', { name: 'Close' }), 'toast close')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-phone-375-switch-toast')
  })
})
