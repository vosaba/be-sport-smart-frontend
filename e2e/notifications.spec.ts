import { expect, type Locator, type Page, test } from '@playwright/test'

import type { AthleteSummaryDto } from '../src/api/types'

import { command, hasSeed, signIn, useLocalApi } from './seed'
import { mockAccount, parker, sidewaysScroll } from './support/mockAccount'

// G1-C7, the notifications panel, in a real browser.
// - Seed runs sign in as the seed parent (Dana) against the real API and only read: no reseed, no saves. Marking
//   read lives in the browser's localStorage, so it changes nothing on the server. In the seed only Ava is due.
//   Athletes are looked up by name (another run may reseed, so ids can change); sign-in is retried once.
// - The empty state uses a mocked account whose athletes measured their height recently.
// NOTIFICATION_SHOTS=<folder> also saves the screenshots for the design check.

const DESK = { width: 1440, height: 900 }
const PHONE = { width: 375, height: 812 }

async function shot(target: Page | Locator, name: string, fullPage = false) {
  const dir = process.env.NOTIFICATION_SHOTS
  if (!dir) return
  if ('goto' in target) await target.screenshot({ path: `${dir}/${name}.png`, fullPage })
  else await target.screenshot({ path: `${dir}/${name}.png` })
}

/** The hit area of a control, counting a ::before layer that enlarges it (.vh-hit). */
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

/** Waits until transitions inside (or around) an element have finished, so a screenshot shows it settled. */
async function settled(el: Locator) {
  await expect(el).toBeVisible()
  await el.evaluate((node) => Promise.all(document.getAnimations().filter((a) => {
    const target = (a.effect as KeyframeEffect | null)?.target
    return target instanceof Node && (target.contains(node) || node.contains(target))
  }).map((a) => a.finished)))
  await el.page().waitForTimeout(250) // MUI's Grow runs on timers, not the Web Animations API
}

const bell = (page: Page) => page.getByRole('button', { name: /^Notifications/ })
const panel = (page: Page) => page.getByRole('dialog', { name: 'Notifications' })
const avaItem = (page: Page) => panel(page).getByRole('region', { name: 'Ava' }).getByRole('button', { name: /Time to measure Ava again/ })

test.describe('seed parent, real API (read only)', () => {
  test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')

  let ids: Record<string, string> = {}
  let saves = 0

  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    // Another run may reseed meanwhile (sessions and ids change): retry the sign-in once.
    await signIn(context.request, 'PARENT').catch(() => signIn(context.request, 'PARENT'))
    const response = await command(context.request, 'athletes/getAthletes', {})
    expect(response.status()).toBe(200)
    const body = (await response.json()) as { athletes: { athlete: { id: string; name: string } }[] }
    ids = Object.fromEntries(body.athletes.map((a) => [a.athlete.name, a.athlete.id]))
    saves = 0
    context.on('request', (request) => { if (request.url().includes('/athletes/saveAthleteValues')) saves++ })
  })

  /** Opens a page with an athlete selected through ?a= and closes the "Now showing" toast. */
  async function openAs(page: Page, name: string, path = '/scorecard', size = DESK) {
    await page.setViewportSize(size)
    await page.goto(`${path}?a=${ids[name]}`)
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    const close = page.getByRole('status').getByRole('button', { name: 'Close' })
    await close.waitFor({ timeout: 2500 }).then(() => close.click(), () => undefined)
    await expect(bell(page)).toBeVisible()
  }

  test('1440: the bell shows 1 for Ava; the panel has Ava\'s group; the item opens her Height slip on /scorecard; close without saving', async ({ page }) => {
    await openAs(page, 'Mia', '/scorecard')
    await expect(bell(page)).toHaveAccessibleName('Notifications, 1 new')
    await expect(bell(page).locator('.shell-bell__cnt')).toHaveText('1')
    await page.mouse.move(0, 0)
    await shot(page, 'desk-1440-bell-badge')

    await bell(page).click()
    await expect(panel(page)).toBeVisible()
    await expect(panel(page).getByRole('heading', { name: 'Notifications' })).toBeVisible()
    await expect(panel(page).getByRole('region')).toHaveCount(1)
    await expect(avaItem(page)).toContainText(/Her last height is from \d+ \w{3}\. Kids grow; the card should too\./)
    await expect(avaItem(page)).toHaveCSS('border-left-color', 'rgb(44, 110, 73)') // Ava's green, unread
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await settled(panel(page))
    await shot(page, 'desk-1440-panel-open')

    await avaItem(page).click()
    await expect(page).toHaveURL(/\/scorecard$/)
    await expect(page.getByText('Now showing Ava')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'Ava’s tryout scorecard' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Athletes and family' }).getByRole('link', { name: /^Ava/ })).toHaveAttribute('aria-current', 'true')
    const slip = page.getByRole('group', { name: 'Entry slip: Ava, Height' })
    await expect(slip).toBeVisible()
    await expect(slip.getByRole('textbox', { name: 'Value in cm' })).toBeFocused()
    await expect(bell(page)).toHaveAccessibleName('Notifications')
    await page.mouse.move(0, 0)
    await shot(page, 'desk-1440-item-opens-slip')

    await slip.getByRole('button', { name: 'Close the slip' }).click()
    await expect(slip).toBeHidden()
    expect(saves).toBe(0)
  })

  test('1440: from Family the item opens Ava\'s scorecard; Mark all read clears the badge and survives a reload', async ({ page }) => {
    await openAs(page, 'Leo', '/family')
    await bell(page).click()
    await panel(page).getByRole('button', { name: 'Mark all read' }).click()
    await expect(panel(page).getByText('You’re all caught up.')).toBeVisible()
    await expect(page.locator('.shell-bell__cnt')).toHaveCount(0)
    await settled(panel(page))
    await shot(page, 'desk-1440-panel-all-read')
    await page.keyboard.press('Escape')
    await expect(bell(page)).toHaveAccessibleName('Notifications')
    await page.reload()
    await expect(bell(page)).toHaveAccessibleName('Notifications')
    await expect(bell(page).locator('.shell-bell__cnt')).toHaveCount(0)

    await bell(page).click()
    await avaItem(page).click()
    await expect(page).toHaveURL(/\/scorecard$/)
    await expect(page.getByRole('group', { name: 'Entry slip: Ava, Height' })).toBeVisible()
    await page.keyboard.press('Escape')
    expect(saves).toBe(0)
  })

  test('keyboard: Enter opens, focus stays in the panel, Escape closes and focus returns to the bell', async ({ page }) => {
    await openAs(page, 'Mia')
    await bell(page).focus()
    await page.keyboard.press('Enter')
    await expect(panel(page)).toBeVisible()
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab')
      expect(await panel(page).evaluate((el) => el.contains(document.activeElement))).toBe(true)
    }
    // The item shows a focus ring.
    await avaItem(page).focus()
    await expect(avaItem(page)).toHaveCSS('outline-style', 'solid')
    await page.keyboard.press('Escape')
    await expect(panel(page)).toBeHidden()
    await expect(bell(page)).toBeFocused()
    // A click outside closes it too.
    await bell(page).click()
    await expect(panel(page)).toBeVisible()
    await page.mouse.click(200, 600)
    await expect(panel(page)).toBeHidden()
  })

  test('375: the sheet fills the screen between the bars; 44 px hit areas; no sideways scroll; the item opens the slip sheet', async ({ page }) => {
    await openAs(page, 'Mia', '/scorecard', PHONE)
    await expect(bell(page)).toHaveAccessibleName('Notifications, 1 new')
    await expectHitArea(bell(page), 'bell')
    await page.mouse.move(0, 0)
    await shot(page, 'phone-375-bell-badge')

    await bell(page).click()
    const sheet = panel(page)
    await expect(sheet).toBeVisible()
    const box = (await sheet.boundingBox())!
    const top = (await page.locator('.shell-mtop').boundingBox())!
    const tabbar = (await page.locator('.shell-tabbar').boundingBox())!
    expect(box.x).toBe(0)
    expect(box.width).toBe(PHONE.width)
    expect(Math.abs(box.y - (top.y + top.height))).toBeLessThanOrEqual(1)
    expect(Math.abs(box.y + box.height - tabbar.y)).toBeLessThanOrEqual(1)
    await expectHitArea(sheet.getByRole('button', { name: 'Mark all read' }), 'Mark all read')
    await expectHitArea(sheet.getByRole('button', { name: 'Close' }), 'close')
    await expectHitArea(avaItem(page), 'item')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    await shot(page, 'phone-375-sheet-open')

    // Close returns focus to the bell.
    await sheet.getByRole('button', { name: 'Close' }).click()
    await expect(sheet).toBeHidden()
    await expect(bell(page)).toBeFocused()

    await bell(page).click()
    await avaItem(page).click()
    await expect(page).toHaveURL(/\/scorecard$/)
    const slip = page.getByRole('dialog', { name: 'Entry slip: Ava, Height' })
    await expect(slip).toBeVisible()
    await settled(slip)
    await shot(page, 'phone-375-item-opens-slip')
    await page.keyboard.press('Escape')
    await expect(slip).toBeHidden()
    expect(saves).toBe(0)
  })
})

test.describe('mocked account', () => {
  /** The Parker three with a height from 10 days ago: nobody is due. */
  function measuredRecently(): AthleteSummaryDto[] {
    const d = new Date(Date.now() - 10 * 86_400_000)
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return [parker.leo, parker.mia, parker.ava].map((a) => ({ ...a, latest: { ...a.latest!, lastHeightOn: day } }))
  }

  for (const [size, name] of [[DESK, 'desk-1440'], [PHONE, 'phone-375']] as const) {
    test(`empty state, ${name}: "Nothing yet." and no badge`, async ({ page }) => {
      await page.setViewportSize(size)
      await mockAccount(page, { kind: 'parent', athletes: measuredRecently(), selected: 'mia-id' })
      await page.goto('/scorecard')
      await expect(bell(page)).toHaveAccessibleName('Notifications')
      await bell(page).click()
      await expect(panel(page).getByText('Nothing yet.')).toBeVisible()
      await expect(panel(page).getByText('Combine Day news and “time to measure again” show up here.')).toBeVisible()
      await expect(panel(page).getByRole('button', { name: 'Mark all read' })).toHaveCount(0)
      expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
      await settled(panel(page))
      await shot(page, `${name}-panel-empty`)
    })
  }

  test('failed to load (athlete list failed): "Couldn\'t load notifications." with Try again', async ({ page }) => {
    await page.setViewportSize(DESK)
    await mockAccount(page, { kind: 'parent', athletes: [parker.leo, parker.mia, parker.ava], failAthletes: true })
    await page.goto('/scorecard')
    await bell(page).click()
    await expect(panel(page).getByRole('alert')).toContainText('Couldn’t load notifications.')
    await expect(panel(page).getByRole('button', { name: 'Try again' })).toBeVisible()
    await settled(panel(page))
    await shot(page, 'desk-1440-panel-failed')
  })
})
