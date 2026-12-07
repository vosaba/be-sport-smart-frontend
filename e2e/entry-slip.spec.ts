import { expect, type Locator, type Page, test } from '@playwright/test'

import { command, hasSeed, reseed, type SeedIds, signIn, useLocalApi } from './seed'
import { sidewaysScroll } from './support/mockAccount'

// G1-C5, the entry slip, in a real browser against the local API as the seed parent (Dana). These tests SAVE values,
// so the file reseeds before it starts and again when it ends (the shared family goes back to its designed values).
// SCORECARD_SHOTS=<folder> also saves the screenshots for the design check.

const DESK = { width: 1440, height: 900 }
const PHONE = { width: 375, height: 812 }
const DEV_STATUS_KEY = 'bss.dev.combineDayStatus'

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
  const dir = process.env.SCORECARD_SHOTS
  if (!dir) return
  if ('goto' in target) await target.screenshot({ path: `${dir}/${name}.png`, fullPage })
  else await target.screenshot({ path: `${dir}/${name}.png` })
}

async function expectHit(locator: Locator, what: string) {
  const box = await locator.boundingBox()
  expect(box, what).not.toBeNull()
  // Rounded: a sheet's transform can leave a 44 px control at 43.9999 px, which no finger can tell from 44.
  expect(Math.round(box!.width), `${what} width`).toBeGreaterThanOrEqual(44)
  expect(Math.round(box!.height), `${what} height`).toBeGreaterThanOrEqual(44)
}

/** The hit area of a control drawn smaller, enlarged by a ::before layer (.vh-hit, MUI small buttons). */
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

/** Waits until a sheet has slid in (its transitions have finished), so a screenshot shows it. */
async function settled(sheet: Locator) {
  await expect(sheet).toBeInViewport()
  await sheet.evaluate((el) => Promise.all(document.getAnimations().filter((a) => {
    const target = (a.effect as KeyframeEffect | null)?.target
    return target instanceof Node && (target.contains(el) || el.contains(target))
  }).map((a) => a.finished)))
}

const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name: `${name}’s tryout scorecard` })
const slip = (page: Page, name = 'Entry slip: Mia, Height') => page.getByRole('group', { name })
const ruler = (page: Page) => page.getByRole('img', { name: /^Ranking sharpness \d+ out of 100/ })

async function sharpness(page: Page): Promise<number> {
  const label = await ruler(page).getAttribute('aria-label')
  return Number(/sharpness (\d+)/.exec(label ?? '')?.[1])
}

async function tileScores(page: Page): Promise<string> {
  return page.getByRole('list', { name: 'Sports ranked for Mia. A lower score is a closer match.' }).innerText()
}

async function open(page: Page, name: 'Mia' | 'Leo' | 'Ava', size = DESK, path = '/scorecard') {
  await page.setViewportSize(size)
  await page.goto(`${path}?a=${seed.athletes[name]}`)
  if (path === '/scorecard') await expect(title(page, name)).toBeVisible()
  // The link switch says "Now showing …"; close it so the screenshots show the page.
  const close = page.getByRole('status').getByRole('button', { name: 'Close' })
  await close.waitFor({ timeout: 2500 }).then(() => close.click(), () => undefined)
}

test.describe('seed parent, real API', () => {
  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signIn(context.request, 'PARENT')
  })

  test('1440: Height opens the tray as the design draws it; Escape closes and focus returns to the box', async ({ page }) => {
    await open(page, 'Mia')
    const box = page.getByRole('button', { name: /^Height, [\d.]+ cm, stamped$/ })
    await box.click()
    const s = slip(page)
    await expect(s).toBeVisible()
    await expect(s).toHaveAttribute('data-slip-layout', 'tray')
    await expect(s.getByText('Mia · Height')).toBeVisible()
    await expect(s.getByText(/^Last stamp: [\d.]+ cm on \d+ \w+\.$/)).toBeVisible()
    await expect(s.getByText(/^\+\d+ sharpness\.$/)).toBeVisible()
    await expect(s.getByRole('img', { name: /^How to measure height: back to the wall/ })).toBeVisible()
    await expect(s.getByRole('textbox', { name: 'Value in cm' })).toBeFocused()
    await expect(box).toHaveAttribute('aria-pressed', 'true')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await page.mouse.move(0, 0)
    await shot(page, 'app-desk-1440-height-open', true)
    await shot(s, 'app-desk-1440-slip')

    await page.keyboard.press('Escape')
    await expect(s).toBeHidden()
    await expect(box).toBeFocused()
  })

  test('768 and 1280: the tray stacks below 1100 px; nothing scrolls sideways', async ({ page }) => {
    for (const width of [768, 1280]) {
      await open(page, 'Mia', { width, height: 1000 })
      await page.getByRole('button', { name: /^Height, / }).click()
      await expect(slip(page)).toBeVisible()
      expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
      await shot(slip(page), `app-${width}-slip`)
    }
  })

  test('acceptance: stamp Mia’s height 149, the band refreshes, the bar says saved; still there after reload and in another browser; Leo unchanged', async ({ page, browser }) => {
    await open(page, 'Mia')
    const before = await tileScores(page)
    const leoBefore = await (await command(page.context().request, 'athletes/getAthleteValues', { athleteId: seed.athletes.Leo })).json()

    // Hold the save for a moment, to see (and shoot) the saving state.
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => { release = resolve })
    await page.route('**/api/v1/athletes/saveAthleteValues', async (route) => { await held; await route.fallback() })

    await page.getByRole('button', { name: /^Height, / }).click()
    await slip(page).getByRole('textbox', { name: 'Value in cm' }).fill('149')
    await slip(page).getByRole('button', { name: 'Stamp it' }).click()
    await expect(page.getByText('Saving to Mia’s card…')).toBeVisible()
    await shot(page.locator('.sc-savebar'), 'app-desk-1440-savebar-saving')
    release()

    await expect(slip(page)).toBeHidden()
    const box = page.getByRole('button', { name: 'Height, 149 cm, stamped' })
    await expect(box).toBeVisible()
    await expect(box).toBeFocused()
    await expect(page.getByText('Saved to Mia’s card')).toBeVisible()
    await expect(page.getByText('· a moment ago')).toBeVisible()
    await expect(page.getByText('Stamps save by themselves.')).toBeVisible()
    await expect.poll(() => tileScores(page)).not.toBe(before)
    await shot(page.locator('.sc-savebar'), 'app-desk-1440-savebar-saved')
    await shot(page.locator('.sc-endrow'), 'app-desk-1440-endrow-saved')
    await page.unroute('**/api/v1/athletes/saveAthleteValues')

    await page.reload()
    await expect(title(page, 'Mia')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Height, 149 cm, stamped' })).toBeVisible()

    const other = await browser.newContext({ baseURL: test.info().project.use.baseURL })
    await useLocalApi(other)
    await signIn(other.request, 'PARENT')
    const page2 = await other.newPage()
    await page2.setViewportSize(DESK)
    await page2.goto(`/scorecard?a=${seed.athletes.Mia}`)
    await expect(page2.getByRole('button', { name: 'Height, 149 cm, stamped' })).toBeVisible()
    await other.close()

    const leoAfter = await (await command(page.context().request, 'athletes/getAthleteValues', { athleteId: seed.athletes.Leo })).json()
    expect(leoAfter).toEqual(leoBefore)
  })

  test('sharpness moves: Face type from Not sure to Oval adds its points; Not sure takes them back', async ({ page }) => {
    await open(page, 'Mia')
    const start = await sharpness(page)
    await page.getByRole('button', { name: 'Face type, marked not sure' }).click()
    const s = slip(page, 'Entry slip: Mia, Face type')
    const points = Number(/\+(\d+)/.exec(await s.getByText(/^\+\d+ sharpness\.$/).innerText())?.[1])
    await s.getByRole('radio', { name: 'Oval' }).check()
    await s.getByRole('button', { name: 'Stamp it' }).click()
    await expect(page.getByRole('button', { name: 'Face type, Oval, stamped' })).toBeVisible()
    await expect.poll(() => sharpness(page)).toBe(start + points)

    await page.getByRole('button', { name: 'Face type, Oval, stamped' }).click()
    await slip(page, 'Entry slip: Mia, Face type').getByRole('button', { name: 'Not sure' }).click()
    await expect(page.getByRole('button', { name: 'Face type, marked not sure' })).toBeVisible()
    await expect.poll(() => sharpness(page)).toBe(start)
  })

  test('scope check: stamp Mia’s weight 39, reload, the box shows 39 kg; mark Resting pulse Didn’t test', async ({ page }) => {
    await open(page, 'Mia')
    await page.getByRole('button', { name: /^Weight, / }).click()
    await slip(page, 'Entry slip: Mia, Weight').getByRole('textbox', { name: 'Value in kg' }).fill('39')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Weight, 39 kg, stamped' })).toBeVisible()

    await page.getByRole('button', { name: /^Resting pulse, / }).click()
    await slip(page, 'Entry slip: Mia, Resting pulse').getByRole('button', { name: 'Didn’t test' }).click()
    await expect(page.getByRole('button', { name: 'Resting pulse, marked didn’t test' })).toBeVisible()

    await page.reload()
    await expect(page.getByRole('button', { name: 'Weight, 39 kg, stamped' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Resting pulse, marked didn’t test' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Face type, marked not sure' })).toBeVisible()
    await page.mouse.move(0, 0)
    await shot(page.locator('.sc-card'), 'app-desk-1440-card-ns-dnt')

    // The slip on a box marked Not sure / Didn't test.
    await page.getByRole('button', { name: 'Resting pulse, marked didn’t test' }).click()
    await expect(slip(page, 'Entry slip: Mia, Resting pulse').getByText(/^Last marked didn’t test on/)).toBeVisible()
    await shot(slip(page, 'Entry slip: Mia, Resting pulse'), 'app-desk-1440-slip-dnt')
    await page.getByRole('button', { name: 'Face type, marked not sure' }).click()
    await expect(slip(page, 'Entry slip: Mia, Face type').getByText(/^Last marked not sure on/)).toBeVisible()
    await shot(slip(page, 'Entry slip: Mia, Face type'), 'app-desk-1440-slip-ns')

    await page.setViewportSize(PHONE)
    await page.keyboard.press('Escape')
    await page.getByRole('heading', { name: /About me/ }).scrollIntoViewIfNeeded()
    await shot(page, 'app-phone-375-ns-dnt-lines')
  })

  test('an invalid value: out of range stays in the slip and saves nothing', async ({ page }) => {
    let saves = 0
    page.on('request', (r) => { if (r.url().includes('saveAthleteValues')) saves++ })
    await open(page, 'Mia')
    await page.getByRole('button', { name: /^Wing span, / }).click()
    const s = slip(page, 'Entry slip: Mia, Wing span')
    await s.getByRole('textbox', { name: 'Value in cm' }).fill('-5')
    await s.getByRole('button', { name: 'Stamp it' }).click()
    await expect(s.getByRole('alert')).toHaveText('That’s below 0 cm. Check the unit?')
    await expect(s.getByRole('textbox', { name: 'Value in cm' })).toHaveAttribute('aria-invalid', 'true')
    expect(saves).toBe(0)
    await shot(s, 'app-desk-1440-slip-invalid')

    await page.setViewportSize(PHONE)
    await expect(page.getByRole('dialog', { name: 'Entry slip: Mia, Wing span' })).toBeVisible()
    const phoneSlip = page.getByRole('dialog').getByRole('group', { name: 'Entry slip: Mia, Wing span' })
    await phoneSlip.getByRole('textbox', { name: 'Value in cm' }).fill('-5')
    await phoneSlip.getByRole('button', { name: 'Stamp it' }).click()
    await expect(phoneSlip.getByRole('alert')).toBeVisible()
    await settled(page.getByRole('dialog', { name: 'Entry slip: Mia, Wing span' }))
    await shot(page, 'app-phone-375-slip-invalid')
    expect(saves).toBe(0)
  })

  test('the facility slip: no input, Combine Day; 1440 and 375', async ({ page }) => {
    // Mia's seeded request is real now (G5-C8): the "none" look is forced with the dev override, as before.
    await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [DEV_STATUS_KEY, JSON.stringify({ state: 'none' })])
    await open(page, 'Mia')
    await page.getByRole('button', { name: 'Shuttle run, measured at a facility' }).click()
    const s = slip(page, 'Entry slip: Mia, Shuttle run')
    await expect(s.getByText('A coach measures shuttle run at a Combine Day, with the other two timed events.')).toBeVisible()
    await expect(s.getByRole('link', { name: 'Combine Day' })).toBeFocused()
    await expect(s.getByRole('textbox')).toHaveCount(0)
    await shot(s, 'app-desk-1440-slip-facility')

    await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [DEV_STATUS_KEY, JSON.stringify({ state: 'requested', requestedOn: seed.seedDay })])
    await open(page, 'Mia', PHONE)
    await page.getByRole('button', { name: /^Shuttle run, Combine Day requested/ }).click()
    const sheet = page.getByRole('dialog', { name: 'Entry slip: Mia, Shuttle run' })
    await expect(sheet.getByText(/^Requested on \d+ \w+\. We’ll contact you within 2 days\.$/)).toBeVisible()
    await settled(sheet)
    await shot(page, 'app-phone-375-slip-facility-requested')
    await sheet.getByRole('link', { name: 'Combine Day' }).click()
    await expect(page).toHaveURL(/\/combine-day$/)
    await expect(sheet).toBeHidden()
  })

  test('375: the slip is a bottom sheet with the strip still visible; focus, Escape, hit areas, no sideways scroll', async ({ page }) => {
    await open(page, 'Mia', PHONE)
    const line = page.getByRole('button', { name: /^Height, / })
    await line.click()
    const sheet = page.getByRole('dialog', { name: 'Entry slip: Mia, Height' })
    await expect(sheet).toBeVisible()
    const s = sheet.getByRole('group', { name: 'Entry slip: Mia, Height' })
    await expect(s).toHaveAttribute('data-slip-layout', 'phone')
    await expect(s.getByRole('textbox', { name: 'Value in cm' })).toBeFocused()
    await expect(page.locator('.sc-strip')).toBeInViewport()
    await expectHitArea(s.getByRole('button', { name: 'Close the slip' }), 'close')
    await expectHit(s.getByRole('button', { name: 'Decrease' }), 'decrease')
    await expectHit(s.getByRole('button', { name: 'Increase' }), 'increase')
    await expectHit(s.getByRole('button', { name: 'Stamp it' }), 'stamp it')
    await expectHitArea(s.getByRole('button', { name: 'Not sure' }), 'not sure')
    await expectHitArea(s.getByRole('button', { name: 'Didn’t test' }), 'didn’t test')
    await expectHitArea(s.getByRole('button', { name: 'Steps and video' }), 'steps and video')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await settled(sheet)
    await shot(page, 'app-phone-375-height-open')

    // Tab stays in the sheet; Escape closes it and focus returns to the line.
    for (let i = 0; i < 12; i++) await page.keyboard.press('Tab')
    expect(await sheet.evaluate((el) => el.contains(document.activeElement))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
    await expect(line).toBeFocused()
  })

  test('the slip off the Scorecard: a centred sheet (1440) and a bottom sheet (375); saves with the given date', async ({ page }) => {
    // What G3's "Add today's height" will do: call openEntrySlip from another page (here through Vite's module URL,
    // the same module instance the app uses).
    const openFromGrowth = async (measuredOn?: string) => {
      const args = JSON.stringify({ athleteId: seed.athletes.Mia, measure: 'height', ...(measuredOn ? { measuredOn } : {}) })
      // Import the module instance the app itself loaded: after a hot update Vite serves it as `…?t=<time>`, and the
      // bare path would give a second store that the page never reads.
      const moduleUrl = await page.evaluate(() => {
        const path = '/src/features/scorecard/entrySlipStore.ts'
        const loaded = performance.getEntriesByType('resource').map((e) => new URL(e.name)).filter((u) => u.pathname === path)
        const last = loaded[loaded.length - 1]
        return last ? last.pathname + last.search : path
      })
      await page.addScriptTag({ type: 'module', content: `import { openEntrySlip } from '${moduleUrl}'; window.__slip = openEntrySlip(${args});` })
    }

    await open(page, 'Leo', DESK, '/growth')
    await openFromGrowth()
    // Mia was not current: the switch toast, then her slip as a centred sheet.
    await expect(page.getByText('Now showing Mia')).toBeVisible()
    const sheet = page.getByRole('dialog', { name: 'Entry slip: Mia, Height' })
    await expect(sheet).toBeVisible()
    await expect(sheet.getByRole('group')).toHaveAttribute('data-slip-layout', 'sheet')
    const box = await sheet.boundingBox()
    expect(box!.width).toBeLessThanOrEqual(720)
    expect(Math.abs(box!.x + box!.width / 2 - DESK.width / 2)).toBeLessThanOrEqual(2)
    await expect(sheet.getByRole('textbox', { name: 'Value in cm' })).toBeFocused()
    await page.mouse.move(0, 0)
    await settled(sheet)
    await shot(page, 'app-desk-1440-slip-off-scorecard')
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
    expect(await page.evaluate(() => (window as unknown as { __slip: Promise<{ saved: boolean }> }).__slip)).toEqual({ saved: false })

    await page.setViewportSize(PHONE)
    const day = new Date(Date.parse(`${seed.seedDay}T12:00:00Z`) - 3 * 86_400_000).toISOString().slice(0, 10)
    await openFromGrowth(day)
    await expect(sheet).toBeVisible()
    await expect(sheet.getByText(/^For \d+ \w+ \d{4}$/)).toBeVisible()
    await settled(sheet)
    await shot(page, 'app-phone-375-slip-off-scorecard')
    await sheet.getByRole('textbox', { name: 'Value in cm' }).fill('148.5')
    await sheet.getByRole('button', { name: 'Stamp it' }).click()
    await expect(sheet).toBeHidden()
    expect(await page.evaluate(() => (window as unknown as { __slip: Promise<{ saved: boolean }> }).__slip)).toEqual({ saved: true })
    const history = await (await command(page.context().request, 'athletes/getAthleteValues', { athleteId: seed.athletes.Mia, includeHistory: true })).json() as { history: { measure: string; value: string; measuredOn: string }[] }
    expect(history.history).toContainEqual(expect.objectContaining({ measure: 'height', value: '148.5', measuredOn: day }))
  })
})
