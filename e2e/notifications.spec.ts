import { readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import { type APIRequestContext, type Browser, type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test'

import { API, command, hasSeed, reseed, signIn, useLocalApi as routeApiToLocalhost } from './seed'
import { mockAccount, parker, sidewaysScroll } from './support/mockAccount'

// The notifications panel (G1-C7) with the server's items (G5-C4), the Family notification settings and the email
// unsubscribe page, in a real browser against the local API.
// - Seed runs CHANGE state (read marks, settings, MeasureAgainJob's items and email): the block reseeds before and
//   after. After a reseed Mia has an open Combine Day request (her "request received" item) and only Ava's height is
//   due; the job is triggered from the durable Hangfire dashboard as the seed staff account. Athletes are looked up by
//   name (another agent may reseed meanwhile); sign-in is retried once.
// - Local email is never sent: Email__Mode=Pickup writes .eml files to the run folder's mail/ (seed addresses only).
//   The unsubscribe test takes the link from the newest measure-again email to the seed parent. Tokens and passwords
//   are never printed.
// - The empty and failed states use a mocked account.
// NOTIFICATION_SHOTS=<folder> saves the screenshots for the design check.

const DESK = { width: 1440, height: 900 }
const PHONE = { width: 375, height: 812 }
const MAIL = process.env.BSS_MAIL_DIR ?? join(homedir(), 'projects/run/be-sport-smart/mail')
const credentialsPath = process.env.BSS_SEED_CREDENTIALS ?? join(homedir(), 'projects/run/be-sport-smart/.seed-credentials')

async function shot(page: Page, name: string, fullPage = false) {
  const dir = process.env.NOTIFICATION_SHOTS
  if (!dir) return
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage })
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
const group = (page: Page, name: string) => panel(page).getByRole('region', { name })
const avaItem = (page: Page) => group(page, 'Ava').getByRole('button', { name: /Time to measure Ava again/ })
const miaItem = (page: Page) => group(page, 'Mia').getByRole('button', { name: /Combine Day request received/ })
const settingsCard = (page: Page) => page.getByRole('region', { name: 'Notifications', exact: true })

type Item = { key: string; kind: string; athleteId: string; read: boolean }
type Preferences = { combineDay: { inApp: boolean; email: boolean }; measureAgain: { inApp: boolean; email: boolean } }

const seedParentEmail = (): string => {
  const line = readFileSync(credentialsPath, 'utf8').split('\n').find((l) => l.startsWith('SEED_PARENT_EMAIL='))
  return line ? line.slice(line.indexOf('=') + 1).trim() : ''
}

/** Signs in; once more after a second when the first try fails (another agent may be reseeding right then). */
async function signInRetry(request: APIRequestContext, account: 'PARENT' | 'STAFF') {
  await signIn(request, account).catch(async () => {
    await new Promise((r) => setTimeout(r, 1000))
    await signIn(request, account)
  })
}

async function reseedRetry(request: APIRequestContext) {
  await reseed(request).catch(async () => {
    await new Promise((r) => setTimeout(r, 1000))
    await reseed(request)
  })
}

async function serverItems(request: APIRequestContext): Promise<Item[]> {
  const response = await command(request, 'notifications/getNotifications', {})
  expect(response.status()).toBe(200)
  return ((await response.json()) as { items: Item[] }).items
}

async function preferences(request: APIRequestContext): Promise<Preferences> {
  const response = await command(request, 'notifications/getNotificationPreferences', {})
  expect(response.status()).toBe(200)
  return (await response.json()) as Preferences
}

/** MeasureAgainJob now, through the durable Hangfire dashboard (Admin only; the recurring id is the job's name). */
async function triggerMeasureAgainJob(request: APIRequestContext) {
  await signInRetry(request, 'STAFF')
  const response = await request.post(`${API}/JobsDashboardDurable/recurring/trigger`, { form: { 'jobs[]': 'MeasureAgainJob' } })
  expect(response.status(), 'trigger MeasureAgainJob').toBeLessThan(300)
}

/** The newest pickup email to `to` with this subject, written after `since`: its /unsubscribe link (path and fragment). */
function unsubscribeLinkFromPickup(to: string, subject: string, since: number): string | null {
  const files = readdirSync(MAIL).filter((f) => f.endsWith('.eml') && !f.startsWith('blocked-'))
    .map((f) => ({ f, at: statSync(join(MAIL, f)).mtimeMs })).filter((x) => x.at >= since).sort((a, b) => b.at - a.at)
  const escaped = to.replace(/[.+]/g, '\\$&')
  for (const { f } of files) {
    const text = readFileSync(join(MAIL, f), 'utf8')
    const end = text.search(/\r?\n\r?\n/)
    const header = text.slice(0, end > 0 ? end : 2000)
    if (!new RegExp(`^To: .*${escaped}`, 'mi').test(header)) continue
    if (!new RegExp(`^Subject: ${subject}\\s*$`, 'mi').test(header)) continue
    const match = /\/unsubscribe#t=([A-Za-z0-9_-]+)/.exec(text)
    if (match) return `/unsubscribe#t=${match[1]}`
  }
  return null
}

test.describe('seed parent, real API (reseeded before and after)', () => {
  test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')
  test.describe.configure({ mode: 'serial' })

  let since = 0
  let ids: Record<string, string> = {}
  const saves = new WeakMap<BrowserContext, number>()

  test.beforeAll(async ({ playwright }) => {
    const request = await playwright.request.newContext()
    since = Date.now() - 1000
    await reseedRetry(request)
    await request.dispose()
  })
  test.afterAll(async ({ playwright }) => {
    const request = await playwright.request.newContext()
    await reseedRetry(request).catch(() => undefined)
    await request.dispose()
  })

  async function parentContext(browser: Browser, viewport = DESK): Promise<{ context: BrowserContext; page: Page }> {
    const context = await browser.newContext({ viewport })
    await routeApiToLocalhost(context)
    await signInRetry(context.request, 'PARENT')
    const response = await command(context.request, 'athletes/getAthletes', {})
    expect(response.status()).toBe(200)
    const body = (await response.json()) as { athletes: { athlete: { id: string; name: string } }[] }
    ids = Object.fromEntries(body.athletes.map((a) => [a.athlete.name, a.athlete.id]))
    saves.set(context, 0)
    context.on('request', (r) => { if (r.url().includes('/athletes/saveAthleteValues')) saves.set(context, (saves.get(context) ?? 0) + 1) })
    return { context, page: await context.newPage() }
  }

  /** Opens a page with an athlete selected through ?a= and closes the "Now showing" toast. */
  async function openAs(page: Page, name: string, path = '/scorecard') {
    await page.goto(`${path}?a=${ids[name]}`)
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    const close = page.getByRole('status').getByRole('button', { name: 'Close' })
    await close.waitFor({ timeout: 2500 }).then(() => close.click(), () => undefined)
    await expect(bell(page)).toBeVisible()
  }

  test('Family settings card: the server\'s defaults at 1440; "Time to measure again, by email" on by keyboard, kept after a reload; the phone row and its sheet at 375', async ({ browser }) => {
    const { context, page } = await parentContext(browser)
    await page.goto('/family')
    const card = settingsCard(page)
    await expect(card.getByRole('switch')).toHaveCount(4, { timeout: 15000 })
    await expect(page.locator('.acc-grid > .acc-card h3')).toHaveText(['Profile', 'Notifications', 'Privacy & data', 'Sign out'])
    const sw = (name: string) => settingsCard(page).getByRole('switch', { name })
    await expect(sw('Combine Day, in the app')).toHaveAttribute('aria-checked', 'true')
    await expect(sw('Combine Day, by email')).toHaveAttribute('aria-checked', 'true')
    await expect(sw('Time to measure again, in the app')).toHaveAttribute('aria-checked', 'true')
    await expect(sw('Time to measure again, by email')).toHaveAttribute('aria-checked', 'false')
    await expect(card).toContainText('No alerts for ranking changes: they would only echo what you typed.')
    for (const s of await card.getByRole('switch').all()) await expectHitArea(s, 'switch')
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await page.mouse.move(0, 0)
    await shot(page, 'desk-1440-family-notifications-card')

    // Keyboard: Tab reaches the next switch; Space turns it on.
    await sw('Time to measure again, in the app').focus()
    await page.keyboard.press('Tab')
    await expect(sw('Time to measure again, by email')).toBeFocused()
    const saved = page.waitForResponse((r) => r.url().includes('/notifications/updateNotificationPreferences'))
    await page.keyboard.press('Space')
    await expect(sw('Time to measure again, by email')).toHaveAttribute('aria-checked', 'true')
    expect((await saved).status()).toBe(200)
    expect((await preferences(context.request)).measureAgain).toEqual({ inApp: true, email: true })
    await page.reload()
    await expect(sw('Time to measure again, by email')).toHaveAttribute('aria-checked', 'true', { timeout: 15000 })

    // Phone: the row after Profile with its summary; the sheet with the four switches.
    await page.setViewportSize(PHONE)
    const row = page.getByRole('button', { name: 'Notifications In app: all · Email: all' })
    await expect(row).toBeVisible()
    await expect(page.locator('.acc-rowbtn b')).toHaveText(['Profile', 'Notifications', 'Privacy & data', 'Sign out'])
    await expectHitArea(row, 'Notifications row')
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    expect(await sidewaysScroll(page)).toBe(0)
    await shot(page, 'phone-375-family-account-rows')
    await row.click()
    const sheet = page.getByRole('dialog', { name: 'Notifications' })
    await expect(sheet.getByRole('switch')).toHaveCount(4)
    for (const s of await sheet.getByRole('switch').all()) await expectHitArea(s, 'switch in the sheet')
    await expectHitArea(sheet.getByRole('button', { name: 'Close' }), 'Close')
    expect(await sidewaysScroll(page)).toBe(0)
    expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    await settled(sheet)
    await shot(page, 'phone-375-family-notifications-sheet')
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await expect(row).toBeFocused()
    expect(saves.get(context)).toBe(0)
    await context.close()
  })

  test('trigger MeasureAgainJob → the badge counts 2 → the panel at 1440 and 375 has Mia\'s "Combine Day request received" and "Time to measure Ava again"', async ({ browser, playwright }) => {
    const { context, page } = await parentContext(browser)
    await openAs(page, 'Mia')
    // Before the job: Mia's request only.
    await expect(bell(page)).toHaveAccessibleName('Notifications, 1 new', { timeout: 15000 })

    const staff = await playwright.request.newContext()
    await triggerMeasureAgainJob(staff)
    await staff.dispose()
    await expect.poll(async () => (await serverItems(context.request)).some((i) => i.kind === 'measureAgain' && i.athleteId === ids.Ava),
      { timeout: 60_000, intervals: [1000] }).toBe(true)
    // The bell asks again on window focus (and every 60 s while the tab is visible).
    await page.waitForTimeout(5200)
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expect(bell(page)).toHaveAccessibleName('Notifications, 2 new')
    await expect(bell(page).locator('.shell-bell__cnt')).toHaveText('2')
    await page.mouse.move(0, 0)
    await shot(page, 'desk-1440-bell-badge')

    await bell(page).click()
    await expect(panel(page).getByRole('region')).toHaveCount(2)
    await expect(panel(page).getByRole('heading', { level: 3 })).toHaveText([/Mia$/, /Ava$/]) // each starts with the avatar's initial
    await expect(miaItem(page)).toContainText('We’ll contact you within 2 days.')
    await expect(miaItem(page)).toContainText('Today')
    await expect(miaItem(page)).toHaveClass(/nt-i--unread/)
    await expect(avaItem(page)).toContainText(/Her last height is from \d+ \w{3}\. Kids grow; the card should too\./)
    await expect(avaItem(page)).toHaveCSS('border-left-color', 'rgb(44, 110, 73)') // Ava's green, unread
    await expect(panel(page)).toContainText('Email and in-app settings are in Family.')
    await expect(panel(page).getByRole('link', { name: 'Family' })).toHaveAttribute('href', '/family#notifications')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await settled(panel(page))
    await shot(page, 'desk-1440-panel-open')
    await page.keyboard.press('Escape')
    await expect(bell(page)).toBeFocused()

    await page.setViewportSize(PHONE)
    await bell(page).click()
    const sheet = panel(page)
    await expect(sheet.getByRole('region')).toHaveCount(2)
    await expectHitArea(sheet.getByRole('button', { name: 'Mark all read' }), 'Mark all read')
    await expectHitArea(sheet.getByRole('button', { name: 'Close' }), 'close')
    await expectHitArea(avaItem(page), 'Ava item')
    await expectHitArea(miaItem(page), 'Mia item')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    await settled(sheet)
    await shot(page, 'phone-375-sheet-open')
    // Keyboard: Tab stays in the sheet; Escape closes it and focus returns to the bell.
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab')
      expect(await sheet.evaluate((el) => el.contains(document.activeElement))).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(bell(page)).toBeFocused()
    expect(saves.get(context)).toBe(0)
    await context.close()
  })

  test('tapping "Time to measure Ava again" opens Ava\'s Height slip on /scorecard ("Now showing Ava"); after a reload it is still read', async ({ browser }) => {
    const { context, page } = await parentContext(browser)
    await openAs(page, 'Leo', '/family')
    await expect(bell(page)).toHaveAccessibleName('Notifications, 2 new', { timeout: 15000 })
    await bell(page).click()
    await avaItem(page).click()
    await expect(page).toHaveURL(/\/scorecard$/)
    await expect(page.getByText('Now showing Ava')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'Ava’s tryout scorecard' })).toBeVisible()
    const slip = page.getByRole('group', { name: 'Entry slip: Ava, Height' })
    await expect(slip).toBeVisible()
    await expect(slip.getByRole('textbox', { name: 'Value in cm' })).toBeFocused()
    await expect(bell(page)).toHaveAccessibleName('Notifications, 1 new')
    await page.mouse.move(0, 0)
    await shot(page, 'desk-1440-item-opens-slip')
    await slip.getByRole('button', { name: 'Close the slip' }).click()
    await expect(slip).toBeHidden()

    // Read on the server: the API and a reload agree.
    await expect.poll(async () => (await serverItems(context.request)).find((i) => i.kind === 'measureAgain')?.read).toBe(true)
    await page.reload()
    await expect(bell(page)).toHaveAccessibleName('Notifications, 1 new', { timeout: 15000 })
    await bell(page).click()
    await expect(avaItem(page)).not.toHaveClass(/nt-i--unread/)
    await expect(miaItem(page)).toHaveClass(/nt-i--unread/)
    await page.keyboard.press('Escape')
    expect(saves.get(context)).toBe(0)
    await context.close()
  })

  test('"Time to measure again, in the app" off: Ava\'s item leaves the panel at once and stays gone after a reload; on again brings it back', async ({ browser }) => {
    const { context, page } = await parentContext(browser)
    await page.goto('/family')
    const sw = () => settingsCard(page).getByRole('switch', { name: 'Time to measure again, in the app' })
    await expect(sw()).toHaveAttribute('aria-checked', 'true', { timeout: 15000 })
    await bell(page).click()
    await expect(avaItem(page)).toBeVisible()
    await page.keyboard.press('Escape')

    await sw().click()
    await expect(sw()).toHaveAttribute('aria-checked', 'false')
    await bell(page).click()
    await expect(group(page, 'Ava')).toHaveCount(0)
    await expect(miaItem(page)).toBeVisible()
    await page.keyboard.press('Escape')

    await page.reload()
    await expect(sw()).toHaveAttribute('aria-checked', 'false', { timeout: 15000 })
    await bell(page).click()
    await expect(miaItem(page)).toBeVisible()
    await expect(group(page, 'Ava')).toHaveCount(0)
    await page.keyboard.press('Escape')

    await sw().click()
    await expect(sw()).toHaveAttribute('aria-checked', 'true')
    await bell(page).click()
    await expect(avaItem(page)).toBeVisible()
    await page.keyboard.press('Escape')
    expect((await preferences(context.request)).measureAgain.inApp).toBe(true)
    await context.close()
  })

  test('375: Mark all read clears the badge, kept after a reload; Mia\'s Combine Day item goes to /combine-day (no name in the address)', async ({ browser }) => {
    const { context, page } = await parentContext(browser, PHONE)
    await openAs(page, 'Ava')
    await expect(bell(page)).toHaveAccessibleName('Notifications, 1 new', { timeout: 15000 })
    await bell(page).click()
    await panel(page).getByRole('button', { name: 'Mark all read' }).click()
    await expect(panel(page).getByText('You’re all caught up.')).toBeVisible()
    await expect(bell(page).locator('.shell-bell__cnt')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect.poll(async () => (await serverItems(context.request)).every((i) => i.read)).toBe(true)
    await page.reload()
    await expect(bell(page)).toHaveAccessibleName('Notifications', { timeout: 15000 })

    await bell(page).click()
    await miaItem(page).click()
    await expect(page).toHaveURL(/\/combine-day$/)
    expect(page.url()).not.toMatch(/mia/i)
    expect(page.url()).not.toContain(ids.Mia)
    await context.close()
  })

  test('the unsubscribe link of the measure-again email works without signing in (1440 and 375); a tampered one reads "This link has expired."', async ({ browser }) => {
    test.setTimeout(180_000)
    // EmailDispatchJob runs every minute: wait for the pickup file.
    let link: string | null = null
    await expect.poll(() => (link = unsubscribeLinkFromPickup(seedParentEmail(), 'Time for a new measurement', since)),
      { timeout: 150_000, intervals: [2000] }).not.toBeNull()

    const anonymous = await browser.newContext({ viewport: DESK })
    await routeApiToLocalhost(anonymous)
    const page = await anonymous.newPage()
    const sent = page.waitForRequest((r) => r.url().includes('/notifications/unsubscribeEmail'))
    await page.goto(link!)
    await sent
    await expect(page.getByRole('heading', { level: 1, name: 'Done.' })).toBeVisible()
    // The fragment left the address before the request.
    expect(await page.evaluate(() => window.location.hash)).toBe('')
    await expect(page).toHaveURL(/\/unsubscribe$/)
    await expect(page.getByText('No more “Time to measure again” emails. Change this any time on your Family page.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
    await expect(page.locator('.shell')).toHaveCount(0) // full screen, no shell
    await shot(page, 'desk-1440-unsubscribe-done')
    await page.setViewportSize(PHONE)
    expect(await sidewaysScroll(page)).toBe(0)
    await expectHitArea(page.getByRole('link', { name: 'Sign in' }), 'Sign in')
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Be Sport Smart, home' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeFocused()
    await shot(page, 'phone-375-unsubscribe-done')

    // The setting is off for the parent.
    const parent = await browser.newContext()
    await signInRetry(parent.request, 'PARENT')
    expect((await preferences(parent.request)).measureAgain.email).toBe(false)
    await parent.close()

    // A tampered token: the expired state.
    await page.setViewportSize(DESK)
    await page.goto('about:blank') // the address differs only by its fragment: a fresh load, as a link from another email
    await page.goto(`${link!.slice(0, -4)}AAAA`)
    await expect(page.getByRole('heading', { level: 1, name: 'This link has expired.' })).toBeVisible()
    await expect(page.getByText(/Unsubscribe links work for 6 months/)).toBeVisible()
    expect(await page.evaluate(() => window.location.hash)).toBe('')
    await shot(page, 'desk-1440-unsubscribe-expired')
    await page.setViewportSize(PHONE)
    expect(await sidewaysScroll(page)).toBe(0)
    await shot(page, 'phone-375-unsubscribe-expired')
    await anonymous.close()
  })
})

test.describe('mocked account', () => {
  for (const [size, name] of [[DESK, 'desk-1440'], [PHONE, 'phone-375']] as const) {
    test(`empty state, ${name}: "Nothing yet." and no badge`, async ({ page }) => {
      await page.setViewportSize(size)
      await mockAccount(page, { kind: 'parent', athletes: [parker.leo, parker.mia, parker.ava], selected: 'mia-id' })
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

  test('failed to load (GetNotifications answered 500): the failed state too', async ({ page }) => {
    await page.setViewportSize(DESK)
    await mockAccount(page, { kind: 'parent', athletes: [parker.leo, parker.mia, parker.ava] })
    await page.route('**/api/v1/notifications/getNotifications', (route) => route.fulfill({ status: 500, body: '' }))
    await page.goto('/scorecard')
    await bell(page).click()
    await expect(panel(page).getByRole('alert')).toContainText('Couldn’t load notifications.')
  })
})
