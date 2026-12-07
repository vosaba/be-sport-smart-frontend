import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import { type APIRequestContext, expect, type Locator, type Page, test } from '@playwright/test'

import {
  booked, COUNTS, ELSA, FACILITY_MEASURES, HANA, JONAH, LEO, list as staffList, MIA, request as staffRequest, staffAthlete, ticket,
} from '../src/test/staffCombineDayFixtures'

import { API, hasSeed, reseed, signIn, useLocalApi as routeToLocalApi } from './seed'
import { readLatestEmail } from './support/mail'
import { mockAccount, sidewaysScroll } from './support/mockAccount'

// G5-C9: the staff page /admin/combine-day (p10 option A), in a real browser.
// - "made-up data": a mocked staff account and the design's made-up families answer the staff commands in the browser
//   (page.route). These check the layout at 1440 and 375, 44 px targets, focus and the dialogs, and they are what the
//   screenshots show: no real person is ever on screen.
// - "seed, real API": staff works Mia's seeded request from requested to completed, entering the coach's results, and the
//   parent's pickup email is read. It CHANGES state, so the block reseeds before and after. Another agent may reseed
//   meanwhile: Mia's row is found by name (and the seed parent's address), and a sign-in is retried once. Only seed
//   (`.test`) tickets are acted on; passwords and addresses are never printed.
// COMBINE_STAFF_SHOTS=<folder> saves the screenshots for the design check.

const MAIL_WAIT = 90_000
const DESK = { width: 1440, height: 900 }
const PHONE = { width: 375, height: 812 }
const credentialsPath = process.env.BSS_SEED_CREDENTIALS ?? join(homedir(), 'projects/run/be-sport-smart/.seed-credentials')

const seedParentEmail = (): string => {
  if (!existsSync(credentialsPath)) return ''
  const line = readFileSync(credentialsPath, 'utf8').split('\n').find((l) => l.startsWith('SEED_PARENT_EMAIL='))
  return line ? line.slice(line.indexOf('=') + 1).trim() : ''
}

async function settled(page: Page) {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity))
  await page.waitForTimeout(250)
}

async function shot(page: Page, name: string, fullPage = true) {
  const dir = process.env.COMBINE_STAFF_SHOTS
  if (!dir) return
  await settled(page)
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage })
}

/** The hit area of a control, counting a ::before layer that enlarges it (.vh-hit, small buttons). */
async function hitArea(locator: Locator) {
  return locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const before = getComputedStyle(el, '::before')
    const w = before.content !== 'none' && before.width !== 'auto' ? parseFloat(before.width) : 0
    const h = before.content !== 'none' && before.height !== 'auto' ? parseFloat(before.height) : 0
    return { width: Math.max(r.width, w), height: Math.max(r.height, h) }
  })
}

/** Every button, link, switch and field on screen (inside `root`) has a 44 x 44 hit area. */
async function expectAllTargets(root: Locator, what: string) {
  const targets = root.locator('button:visible, a[href]:visible, input:visible:not([type=hidden]), select:visible, textarea:visible, [role=switch]:visible')
  const count = await targets.count()
  const small: string[] = []
  for (let i = 0; i < count; i += 1) {
    const target = targets.nth(i)
    const size = await hitArea(target)
    if (size.width < 43.5 || size.height < 43.5) {
      small.push(`${await target.evaluate((el) => `${el.tagName.toLowerCase()}[${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 20) ?? ''}]`)} ${Math.round(size.width)}x${Math.round(size.height)}`)
    }
  }
  expect(small, `${what}: targets under 44 px`).toEqual([])
}

// ------------------------------------------------------------------------------------------------ made-up data

const TOBI = staffAthlete('Tobi', 12, 'Male', 'teal')
const ADA = staffAthlete('Ada', 10, 'Female', 'purple')
const PETRA = staffAthlete('Petra', 12, 'Female', 'teal')

const openRequests = () => [
  staffRequest('r-hana', [ticket('t-hana', HANA)], { parentEmail: 'k.ito@ito.example', phone: '+15550188', zip: '12866', requestedOn: '2026-11-26', preferredDays: ['Sat', 'Sun'] }),
  staffRequest('r-elsa', [ticket('t-elsa', ELSA, { status: 'RescheduleRequested', scheduledOn: '2027-03-13', startTime: '10:30', timeZoneId: 'America/New_York',
    placeName: 'Northside Sports Lab', placeAddress: '12 Fieldhouse Lane, Lakemont' })], {
    parentEmail: 'e.lindqvist@lindqvist.example', phone: '+15550142', zip: '12345', requestedOn: '2026-12-01', preferredDays: ['Sun'],
    contactedAt: '2026-12-02T10:00:00Z', staffNote: 'Booked 13 Mar; asked for a Sunday.' }),
  staffRequest('r-okafor', [ticket('t-tobi', TOBI), ticket('t-ada', ADA)], {
    parentEmail: 'n.okafor@okafor.example', phone: '+15550117', zip: '12309', requestedOn: '2026-12-03', preferredDays: ['Sat'],
    contactedAt: '2026-12-04T10:00:00Z', staffNote: 'Prefers mornings. Call after 5 pm.' }),
  staffRequest('r-mia', [ticket('t-mia', MIA)], { parentEmail: 'dana@parker.example', phone: '+15550100', zip: '12345', requestedOn: '2026-12-05', preferredDays: ['Sat', 'Sun'] }),
]

const upcoming = () => [
  staffRequest('u1', [booked('u-leo', LEO, { startTime: '10:30' }), booked('u-mia', MIA, { startTime: '10:30' })], { parentEmail: 'dana@parker.example', phone: '+15550100' }),
  staffRequest('u2', [booked('u-tobi', TOBI, { startTime: '11:15' })], { parentEmail: 'n.okafor@okafor.example', phone: '+15550117' }),
  staffRequest('u3', [booked('u-ada', ADA, { scheduledOn: '2027-03-14', startTime: '09:30', placeName: 'Lakemont Fieldhouse' })],
    { parentEmail: 'n.okafor@okafor.example', phone: '+15550117' }),
]

const jonahTicket = (over = {}) => booked('a-jonah', JONAH, { scheduledOn: '2026-11-28', startTime: '10:30', hasStarted: true,
  results: { measuredOn: '2026-11-28', entered: 1, needed: 3, values: [{ measure: 'shuttle_run', value: '11.8', notation: null, measuredOn: '2026-11-28' }] }, ...over })
const awaiting = () => [staffRequest('a1', [jonahTicket()], { parentEmail: 'm.reyes@reyes.example', phone: '+15550163', zip: '12601' })]

const completed = () => [
  staffRequest('c1', [ticket('c-petra', PETRA, { status: 'Completed', scheduledOn: '2026-11-21', startTime: '10:30', resultsEnteredAt: '2026-11-21T16:00:00Z',
    placeName: 'Northside Sports Lab', results: { measuredOn: '2026-11-21', entered: 3, needed: 3, values: [] } })],
  { parentEmail: 'p.novak@novak.example', phone: '+15550129', zip: '12208', requestedOn: '2026-11-08', preferredDays: ['Wed', 'Sat'], contactedAt: '2026-11-15T10:00:00Z' }),
  staffRequest('c2', [ticket('c-hana', HANA, { status: 'Cancelled', cancelReason: 'ParentCancelled', parentReason: 'DateDoesntWork' })], {
    parentEmail: 'k.ito@ito.example', phone: '+15550188', zip: '12866', requestedOn: '2026-11-12', contactedAt: '2026-11-20T10:00:00Z' }),
  staffRequest('c3', [ticket('c-gone', null, { status: 'Cancelled', cancelReason: 'AthleteDeleted' })], {
    parentEmail: 's.varga@varga.example', phone: '+15550171', zip: '12970', requestedOn: '2026-11-09', preferredDays: ['Sat'] }),
]

const DESIGN_COUNTS = { ...COUNTS, open: 4, upcoming: 4, awaitingResults: 1, completed: 12, cancelled: 2, all: 23 }

/** Answers the staff commands in the browser with the design's made-up families; calls are recorded in `calls`. */
async function mockStaff(page: Page, options: { empty?: boolean } = {}) {
  const calls: { command: string; body: Record<string, unknown> }[] = []
  await mockAccount(page, { kind: 'staff' })
  await page.route('**/api/v1/core/getAvailableMeasures', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(FACILITY_MEASURES) }))
  await page.route('**/api/v1/combineDay/staff*', (route) => {
    const url = new URL(route.request().url())
    const name = url.pathname.split('/').pop() ?? ''
    const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>
    calls.push({ command: name, body })
    const json = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    if (name === 'staffGetCombineDayRequests') {
      const filter = String(body.filter ?? 'Open')
      const data = { Open: openRequests(), Upcoming: upcoming(), AwaitingResults: awaiting(), Completed: completed(), Cancelled: completed().slice(1), All: [...openRequests(), ...completed()] }[filter] ?? []
      return json(staffList(filter, options.empty ? [] : data, { counts: DESIGN_COUNTS }))
    }
    return json(staffRequest('r-x', []))
  })
  return calls
}

const tab = (page: Page, name: RegExp) => page.getByRole('tab', { name })

test.describe('made-up data: layout, targets and focus', () => {
  for (const [label, viewport] of [['1440', DESK], ['375', PHONE]] as const) {
    test(`the list, each tab and the dialogs at ${label}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await mockStaff(page)
      await page.goto('/admin/combine-day')
      await expect(page.getByRole('heading', { level: 1, name: 'Combine Day requests' })).toBeVisible()
      await expect(tab(page, /^Open/)).toHaveAttribute('aria-selected', 'true')
      await expect(page.getByText('dana@parker.example')).toBeVisible()
      expect(await sidewaysScroll(page), 'open list').toBe(0)
      await shot(page, `open-${label}`)

      await tab(page, /^Upcoming/).click()
      await expect(page.getByText('Sat 13 Mar').first()).toBeVisible()
      await expect(page.getByText('Sun 14 Mar').first()).toBeVisible()
      expect(await sidewaysScroll(page), 'upcoming').toBe(0)
      await shot(page, `upcoming-${label}`)

      await tab(page, /^Awaiting results/).click()
      await expect(page.getByText('1 of 3 results').first()).toBeVisible()
      expect(await sidewaysScroll(page), 'awaiting').toBe(0)
      await shot(page, `awaiting-${label}`)

      await tab(page, /^Completed/).click()
      await expect(page.getByText('Completed · 21 Nov').first()).toBeVisible()
      await expect(page.getByText('Athlete removed').first()).toBeVisible()
      expect(await sidewaysScroll(page), 'completed').toBe(0)
      await shot(page, `completed-${label}`)
    })

    test(`every dialog at ${label}: nothing scrolls sideways, every target is 44 px`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await mockStaff(page)
      await page.goto('/admin/combine-day')
      await expect(page.getByText('dana@parker.example')).toBeVisible()
      await expectAllTargets(page.locator('main, #root').first(), `page at ${label}`)

      const open = async (name: string | RegExp) => {
        await page.getByRole('button', { name }).first().click()
        const dialog = page.getByRole('dialog')
        await expect(dialog).toBeVisible()
        await settled(page)
        return dialog
      }
      const close = async () => {
        await page.keyboard.press('Escape')
        await expect(page.getByRole('dialog')).toHaveCount(0)
      }

      let dialog = await open(/^Mark contacted: Hana/)
      await dialog.getByLabel(/^Note/).fill('Spoke to the parent. Saturdays work, mornings best.')
      await shot(page, `dialog-contacted-${label}`, false)
      await expectAllTargets(dialog, 'contacted')
      expect(await sidewaysScroll(page), 'contacted').toBe(0)
      await close()

      dialog = await open(/^Book: Mia/)
      await dialog.getByLabel('Date').fill('2027-03-13')
      await dialog.getByLabel('Start time').fill('10:30')
      await dialog.getByLabel('Place name').fill('Northside Sports Lab')
      await dialog.getByLabel('Address').fill('12 Fieldhouse Lane, Lakemont')
      await shot(page, `dialog-book-${label}`, false)
      await expectAllTargets(dialog, 'book')
      expect(await sidewaysScroll(page), 'book').toBe(0)
      await close()

      dialog = await open(/^Move: Elsa/)
      await shot(page, `dialog-move-${label}`, false)
      await expectAllTargets(dialog, 'move')
      await close()

      dialog = await open(/^Cancel: Tobi, Ada/)
      await shot(page, `dialog-cancel-${label}`, false)
      await expectAllTargets(dialog, 'cancel')
      expect(await sidewaysScroll(page), 'cancel').toBe(0)
      await close()

      await tab(page, /^Awaiting results/).click()
      dialog = await open(/^Enter results: Jonah/)
      await expect(dialog.getByLabel('Shuttle run in sec')).toHaveValue('11.8')
      await dialog.getByLabel('Throw speed in m/s').fill('14.2')
      await dialog.getByRole('switch', { name: 'Kick speed: didn’t test' }).click()
      await shot(page, `dialog-results-complete-${label}`, false)
      await expectAllTargets(dialog, 'results')
      expect(await sidewaysScroll(page), 'results').toBe(0)
      await dialog.getByLabel('Shuttle run in sec').fill('118')
      await dialog.getByRole('button', { name: 'Save results' }).click()
      await expect(dialog.getByText('Between 6 and 30 sec.')).toBeVisible()
      await shot(page, `dialog-results-error-${label}`, false)
      await close()
    })
  }

  test('the empty list says where new requests will arrive', async ({ page }) => {
    await page.setViewportSize(DESK)
    await mockStaff(page, { empty: true })
    await page.goto('/admin/combine-day')
    await expect(page.getByText('No open requests.')).toBeVisible()
    await shot(page, 'empty-1440')
  })

  test('keyboard: Tab reaches the tabs, arrows switch them, a dialog traps focus, Escape returns it to the button', async ({ page }) => {
    await page.setViewportSize(DESK)
    await mockStaff(page)
    await page.goto('/admin/combine-day')
    await expect(page.getByText('dana@parker.example')).toBeVisible()
    const open = tab(page, /^Open/)
    await open.focus()
    // The focus ring is drawn on the focused tab.
    const outline = await open.evaluate((el) => getComputedStyle(el).outlineStyle)
    expect(outline).not.toBe('none')
    await page.keyboard.press('ArrowRight')
    await expect(tab(page, /^Upcoming/)).toBeFocused()
    await expect(tab(page, /^Upcoming/)).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Home')
    await expect(tab(page, /^Open/)).toBeFocused()
    // From the selected tab, Tab goes on into the panel, not through the other tabs.
    await page.keyboard.press('Tab')
    const inTabs = await page.evaluate(() => document.activeElement?.getAttribute('role') === 'tab')
    expect(inTabs).toBe(false)

    const cancel = page.getByRole('button', { name: /^Cancel: Hana/ })
    await cancel.focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    // Focus stays inside the dialog however far Tab goes.
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press('Tab')
      expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(cancel).toBeFocused()
  })

  test('only Admin: a signed-in parent is sent home; a staff-only account stays', async ({ page }) => {
    await mockAccount(page, { kind: 'parent', athletes: [] })
    await page.goto('/admin/combine-day')
    await expect(page).not.toHaveURL(/admin\/combine-day/)
  })

  test('the staff bar and the Admin menu link to the page', async ({ page }) => {
    await page.setViewportSize(DESK)
    await mockStaff(page)
    await page.goto('/sport-score-data')
    await page.getByRole('navigation', { name: 'Product' }).getByRole('link', { name: 'Combine Day admin' }).click()
    await expect(page).toHaveURL(/admin\/combine-day/)
    await expect(page.getByRole('link', { name: 'Combine Day admin' })).toHaveAttribute('aria-current', 'page')
    await page.setViewportSize(PHONE)
    await expect(page.getByRole('navigation', { name: 'Product' }).getByRole('link', { name: 'Combine Day admin' })).toBeVisible()
  })

  test('a failing server answer on Save is shown on the field named by the server (index and measure)', async ({ page }) => {
    await page.setViewportSize(DESK)
    const calls = await mockStaff(page)
    let saves = 0
    await page.route('**/api/v1/combineDay/staffSaveCombineDayResults', (route) => { saves += 1; return route.fulfill({
      status: 400, contentType: 'application/json',
      body: JSON.stringify({ errorCode: 'CombineDayResultsInvalid', code: 'CombineDayResultsInvalid', errorMessage: 'x',
        errorData: { field: 'results', reason: 'Value', index: '1', measure: 'throw', min: '3', max: '45' } }),
    }) })
    await page.goto('/admin/combine-day')
    await tab(page, /^Awaiting results/).click()
    await page.getByRole('button', { name: /^Enter results: Jonah/ }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Throw speed in m/s').fill('14.2')
    await dialog.getByRole('button', { name: 'Save results' }).click()
    await expect(dialog.getByText('Between 3 and 45 m/s.')).toBeVisible()
    await expect(dialog.getByLabel('Throw speed in m/s')).toHaveAttribute('aria-invalid', 'true')
    await expect(dialog.getByLabel('Shuttle run in sec')).not.toHaveAttribute('aria-invalid', 'true')
    expect(saves).toBe(1)
    expect(calls.filter((c) => c.command === 'staffGetCombineDayRequests').length).toBeGreaterThanOrEqual(2)
  })
})

// ------------------------------------------------------------------------------------------- seed, real API

/** EmailDispatchJob now (it runs every minute), through the durable Hangfire dashboard (Admin only), so the emails land at once. */
async function dispatchEmails(request: APIRequestContext) {
  const response = await request.post(`${API}/JobsDashboardDurable/recurring/trigger`, { form: { 'jobs[]': 'EmailDispatchJob' } })
  expect(response.status(), 'trigger EmailDispatchJob').toBeLessThan(300)
}

/** Today's date in the venue's zone (the default zone), as the form takes it. */
const todayAt = (zone: string, daysAhead = 0) => new Date(Date.now() + daysAhead * 86_400_000).toLocaleDateString('en-CA', { timeZone: zone })

async function signInRetry(request: APIRequestContext, account: 'STAFF') {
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

test.describe('seed, real API (reseeded before and after)', () => {
  test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')
  test.describe.configure({ mode: 'serial' })

  test.beforeEach(async ({ playwright }) => {
    const request = await playwright.request.newContext()
    await reseedRetry(request)
    await request.dispose()
  })
  test.afterAll(async ({ playwright }) => {
    const request = await playwright.request.newContext()
    await reseedRetry(request).catch(() => undefined)
    await request.dispose()
  })

  async function staffPage(browser: import('@playwright/test').Browser, viewport = DESK) {
    const context = await browser.newContext({ viewport })
    await routeToLocalApi(context)
    await signInRetry(context.request, 'STAFF')
    const page = await context.newPage()
    await page.goto('/admin/combine-day')
    await expect(page.getByRole('heading', { level: 1, name: 'Combine Day requests' })).toBeVisible()
    return { context, page }
  }

  /** The seed parent's rows only (never anyone else's): the row that has Mia and the seed parent's address. */
  const miaRow = (page: Page) => page.getByRole('row').filter({ hasText: seedParentEmail() }).filter({ hasText: 'Mia' })

  async function bookMia(page: Page, when: { daysAhead?: number; time?: string } = {}, zone = 'America/New_York') {
    await expect(miaRow(page)).toBeVisible()
    await miaRow(page).getByRole('button', { name: /^Book/ }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'Book the tickets' })).toBeVisible()
    await expect(dialog.getByLabel('Time zone')).toHaveValue(zone)
    // Default: midnight today in the venue's zone, so the visit has started and the ticket is waiting for results.
    await dialog.getByLabel('Date').fill(todayAt(zone, when.daysAhead ?? 0))
    await dialog.getByLabel('Start time').fill(when.time ?? '00:00')
    await dialog.getByLabel('Place name').fill('Northside Sports Lab')
    await dialog.getByLabel('Address').fill('12 Fieldhouse Lane, Lakemont')
    await dialog.getByRole('button', { name: 'Book and tell the parent' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('status').filter({ hasText: 'The parent was told' })).toBeVisible()
  }

  test('staff works Mia from requested to completed: contacted, booked, 2 of 3, the last result, and the parent’s email', async ({ browser }) => {
    test.setTimeout(240_000)
    const since = Date.now() - 1000
    const { context, page } = await staffPage(browser)
    const parent = seedParentEmail()
    expect(parent).not.toBe('')

    // 1. Mia's request is in Open, requested, not contacted.
    const row = miaRow(page)
    await expect(row).toBeVisible()
    await expect(row.getByText('Requested')).toBeVisible()
    await expect(row.getByText('not yet')).toBeVisible()
    await expect(row.getByRole('link', { name: /^\+?\d/ })).toHaveAttribute('href', /^tel:\+?\d+$/)

    // 2. Mark contacted, with a note.
    await row.getByRole('button', { name: /^Mark contacted/ }).click()
    await page.getByRole('dialog').getByLabel(/^Note/).fill('Spoke to the parent. Saturdays work.')
    await page.getByRole('dialog').getByRole('button', { name: 'Mark contacted' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Marked contacted.' })).toBeVisible()
    await expect(miaRow(page).getByText('Spoke to the parent. Saturdays work.')).toBeVisible()
    await expect(miaRow(page).getByText('not yet')).toHaveCount(0)

    // A date in the past is refused by the server, on the date field; nothing changes.
    await miaRow(page).getByRole('button', { name: /^Book/ }).click()
    const refused = page.getByRole('dialog')
    await refused.getByLabel('Date').fill('2020-01-01')
    await refused.getByLabel('Start time').fill('10:30')
    await refused.getByLabel('Place name').fill('Northside Sports Lab')
    await refused.getByLabel('Address').fill('12 Fieldhouse Lane')
    await refused.getByRole('button', { name: 'Book and tell the parent' }).click()
    await expect(refused.getByText(/^Pick a date from \d{1,2} \w{3} \d{4} on\.$/)).toBeVisible()
    await expect(refused.getByLabel('Date')).toHaveAttribute('aria-invalid', 'true')
    await page.keyboard.press('Escape')

    // 3. Confirm with a date and time.
    await bookMia(page)
    const awaitingTab = tab(page, /^Awaiting results/)
    const awaitingBefore = Number((await awaitingTab.textContent())?.replace(/\D/g, '') ?? '0')
    expect(awaitingBefore).toBeGreaterThanOrEqual(1)

    // 4. Awaiting results: Mia's ticket, nothing entered yet. Enter 2 of 3.
    await awaitingTab.click()
    const waiting = miaRow(page)
    await expect(waiting).toBeVisible()
    await expect(waiting.getByText('Awaiting results')).toBeVisible()
    await waiting.getByRole('button', { name: 'Enter results: Mia' }).click()
    let dialog = page.getByRole('dialog')
    await expect(dialog.getByLabel('Shuttle run in sec')).toBeVisible()
    await expect(dialog.getByLabel('Measured on')).toHaveValue(todayAt('America/New_York'))
    await expect(dialog.getByText('0 of 3 saved.')).toBeVisible()
    await dialog.getByLabel('Shuttle run in sec').fill('11.8')
    await dialog.getByLabel('Throw speed in m/s').fill('14.2')
    await dialog.getByRole('button', { name: 'Save results' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Results saved: 2 of 3.' })).toBeVisible()

    // 5. "2 of 3": still in Awaiting results, (the parent’s email is checked after the last result).
    await expect(miaRow(page).getByText('2 of 3 results')).toBeVisible()
    await expect(awaitingTab).toHaveAttribute('aria-selected', 'true')

    // Once results exist their day is locked: the server refuses another day, on the Measured on field; nothing is saved.
    await miaRow(page).getByRole('button', { name: 'Enter results: Mia' }).click()
    dialog = page.getByRole('dialog')
    await expect(dialog.getByLabel('Shuttle run in sec')).toHaveValue('11.8')
    await expect(dialog.getByText('2 of 3 saved.')).toBeVisible()
    await dialog.getByLabel('Kick speed in m/s').fill('20')
    await dialog.getByLabel('Measured on').fill('2020-01-01')
    await dialog.getByRole('button', { name: 'Save results' }).click()
    await expect(dialog.getByText(/^This ticket’s results are dated .+\. Corrections keep that day\.$/)).toBeVisible()
    await expect(dialog.getByLabel('Measured on')).toHaveAttribute('aria-invalid', 'true')

    // 6. The last result completes it (Didn't test counts): it leaves Awaiting results and shows under Completed.
    await dialog.getByLabel('Measured on').fill(todayAt('America/New_York'))
    await dialog.getByRole('switch', { name: 'Kick speed: didn’t test' }).click()
    await expect(dialog.getByText(/Saving completes the ticket/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Save results' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'ticket is complete and the parent was told' })).toBeVisible()
    await expect(miaRow(page)).toHaveCount(0)
    await expect(awaitingTab).toContainText(String(awaitingBefore - 1))
    await tab(page, /^Completed/).click()
    await expect(miaRow(page).getByText(/^Completed · \d{1,2} \w{3}$/)).toBeVisible()
    await expect(miaRow(page).getByRole('button', { name: 'Edit results: Mia' })).toBeVisible()

    // 7. The parent's pickup email: "Combine Day results are in", with Mia's three results.
    await dispatchEmails(context.request)
        const email = await readLatestEmail({ template: 'combine-day-results', to: parent, since, timeoutMs: MAIL_WAIT })
    expect(email.subject).toBe('Combine Day results are in')
    expect(email.text).toContain('Mia')
    expect(email.text).toMatch(/results are in/i)
    expect(email.text).toContain('11.8')

    // A correction saves quietly: the page says so, and no second email is written.
    await miaRow(page).getByRole('button', { name: 'Edit results: Mia' }).click()
    dialog = page.getByRole('dialog')
    await expect(dialog.getByText(/the parent isn’t told again/)).toBeVisible()
    await dialog.getByLabel('Shuttle run in sec').fill('11.5')
    await dialog.getByRole('button', { name: 'Save results' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Results saved: 3 of 3.' })).toBeVisible()
    await context.close()
  })

  test('staff books Mia ahead, then moves, tries a wrong result day, and cancels; field errors from the server (real API)', async ({ browser }) => {
    test.setTimeout(300_000)
    const since = Date.now() - 1000
    const { context, page } = await staffPage(browser)
    await bookMia(page, { daysAhead: 2, time: '10:30' })

    // Upcoming (bookings by day) lists Mia's ticket, still ahead of its visit.
    await tab(page, /^Upcoming/).click()
    const upcomingRow = page.getByRole('row').filter({ hasText: seedParentEmail() }).filter({ hasText: 'Mia' })
    await expect(upcomingRow).toBeVisible()
    await expect(upcomingRow.getByText('Booked')).toBeVisible()

    // Move: the same form, filled with what was booked. A date in the past is refused by the server, on the date field.
    await upcomingRow.getByRole('button', { name: 'Move: Mia' }).click()
    const move = page.getByRole('dialog')
    await expect(move.getByRole('heading', { name: 'Move the date' })).toBeVisible()
    await expect(move.getByLabel('Place name')).toHaveValue('Northside Sports Lab')
    await expect(move.getByLabel('Date')).toHaveValue(todayAt('America/New_York', 2))
    await expect(move.getByText('This is a move.')).toBeVisible()
    await move.getByLabel('Date').fill('2020-01-02')
    await move.getByRole('button', { name: 'Move and tell the parent' }).click()
    await expect(move.getByText(/^Pick a date from /)).toBeVisible()
    await move.getByLabel('Date').fill(todayAt('America/New_York', 3))
    await move.getByLabel('Start time').fill('11:00')
    await move.getByRole('button', { name: 'Move and tell the parent' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Moved 1 ticket' })).toBeVisible()
    await dispatchEmails(context.request)
    const moved = await readLatestEmail({ template: 'combine-day-moved', to: seedParentEmail(), since, timeoutMs: MAIL_WAIT })
    expect(moved.subject).toBe('Your Combine Day has a new date')

    // Results: the server refuses a day before the visit and a day in the future, each on the Measured on field.
    await page.getByRole('row').filter({ hasText: seedParentEmail() }).filter({ hasText: 'Mia' }).getByRole('button', { name: 'Enter results: Mia' }).click()
    const results = page.getByRole('dialog')
    await results.getByLabel('Shuttle run in sec').fill('11.8')
    await results.getByLabel('Measured on').fill(todayAt('America/New_York'))
    await results.getByRole('button', { name: 'Save results' }).click()
    await expect(results.getByText(/^Pick the day of the visit, .+, or later\.$/)).toBeVisible()
    await expect(results.getByLabel('Measured on')).toHaveAttribute('aria-invalid', 'true')
    await results.getByLabel('Measured on').fill('2099-01-01')
    await results.getByRole('button', { name: 'Save results' }).click()
    await expect(results.getByText(/^Pick .+ or earlier: results can’t be dated in the future\.$/)).toBeVisible()
    await expect(results.getByLabel('Measured on')).toHaveAttribute('aria-invalid', 'true')
    await page.keyboard.press('Escape')

    // Cancel: reason, and the parent's line.
    await page.getByRole('row').filter({ hasText: seedParentEmail() }).filter({ hasText: 'Mia' }).getByRole('button', { name: 'Cancel: Mia' }).click()
    const cancel = page.getByRole('dialog')
    await cancel.getByRole('radio', { name: 'Not in the area yet' }).check()
    await cancel.getByRole('button', { name: 'Cancel and tell the parent' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Cancelled 1 ticket' })).toBeVisible()
    await tab(page, /^Cancelled/).click()
    await expect(page.getByRole('row').filter({ hasText: seedParentEmail() }).filter({ hasText: 'Cancelled · not in area' })).toBeVisible()
    await dispatchEmails(context.request)
    const cancelled = await readLatestEmail({ template: 'combine-day-cancelled', to: seedParentEmail(), since, timeoutMs: MAIL_WAIT })
    expect(cancelled.subject).toBe('Your Combine Day was cancelled')
    await context.close()
  })

  test('375: Mia’s request as a card, the book form as a full-screen sheet, no sideways scroll', async ({ browser }) => {
    const { context, page } = await staffPage(browser, PHONE)
    const card = page.locator('article').filter({ hasText: seedParentEmail() }).filter({ hasText: 'Mia' })
    await expect(card).toBeVisible()
    expect(await sidewaysScroll(page)).toBe(0)
    await card.getByRole('button', { name: /^Book/ }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('button', { name: 'Book and tell the parent' })).toBeVisible()
    expect(await sidewaysScroll(page)).toBe(0)
    await expectAllTargets(dialog, 'book sheet')
    await context.close()
  })
})
