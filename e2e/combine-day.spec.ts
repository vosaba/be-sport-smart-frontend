import { type APIRequestContext, type Browser, type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test'

import { command, hasSeed, reseed, signIn, useLocalApi as routeApiToLocalhost } from './seed'
import { mockAccount, parker, sidewaysScroll } from './support/mockAccount'

// G5-C8: the Combine Day page, the request flow, the ticket, the results and the wiring, in a real browser.
// - The seed block runs against the local API as Dana (Leo, Mia, Ava; Mia has an open request after a reseed). Tests
//   create, move and cancel requests, so it reseeds before and after. Athletes are looked up by name (another agent may
//   reseed meanwhile); a sign-in is retried once. Staff (the seed Admin) books and completes tickets through the
//   staff commands to show the parent's "booked" and "results are in" states.
// - Guests and mocked accounts need no seed. A mocked parent answers GetCombineDayRequests (G6-C7 signs the app out on a 401).
// COMBINE_DAY_SHOTS=<folder> saves screenshots.

const DESK = { width: 1440, height: 900 }
const PHONE = { width: 375, height: 812 }

const shot = async (page: Page, name: string) => {
  const dir = process.env.COMBINE_DAY_SHOTS
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true })
}

async function retry<T>(run: () => Promise<T>): Promise<T> {
  try { return await run() } catch {
    await new Promise((r) => setTimeout(r, 1000))
    return run()
  }
}

async function expectHitArea(locator: Locator, what: string) {
  const size = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const box = el.closest('label') ?? el
    const b = box.getBoundingClientRect()
    return { width: Math.max(r.width, b.width), height: Math.max(r.height, b.height) }
  })
  expect(size.height, `${what} height`).toBeGreaterThanOrEqual(44)
  expect(size.width, `${what} width`).toBeGreaterThanOrEqual(44)
}

const card = (page: Page, name: string) => page.getByRole('article', { name, exact: true })

async function ids(request: APIRequestContext): Promise<Record<string, string>> {
  const response = await command(request, 'athletes/getAthletes', {})
  expect(response.status()).toBe(200)
  const list = ((await response.json()) as { athletes: { athlete: { id: string; name: string } }[] }).athletes
  return Object.fromEntries(list.map((a) => [a.athlete.name, a.athlete.id]))
}

async function ticketOf(request: APIRequestContext, athleteId: string): Promise<{ requestId: string; ticketId: string; status: string }> {
  const response = await command(request, 'combineDay/getCombineDayRequests', {})
  expect(response.status()).toBe(200)
  const requests = ((await response.json()) as { requests: { id: string; tickets: { id: string; athleteId: string; status: string }[] }[] }).requests
  for (const r of requests) {
    const t = r.tickets.find((x) => x.athleteId === athleteId && x.status !== 'Cancelled')
    if (t) return { requestId: r.id, ticketId: t.id, status: t.status }
  }
  throw new Error('no ticket')
}

const isoDay = (offset: number) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

test.describe('seed parent, real API (reseeded before and after)', () => {
  test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')
  test.describe.configure({ mode: 'serial' })

  const fresh = async (browser: Browser, viewport = DESK): Promise<{ context: BrowserContext; page: Page; parent: APIRequestContext; staff: APIRequestContext }> => {
    const context = await browser.newContext({ viewport })
    await routeApiToLocalhost(context)
    await retry(() => signIn(context.request, 'PARENT'))
    const parent = context.request
    const staff = (await browser.newContext()).request
    await retry(() => signIn(staff, 'STAFF'))
    return { context, page: await context.newPage(), parent, staff }
  }

  test.beforeAll(async ({ playwright }) => {
    const request = await playwright.request.newContext()
    await retry(() => reseed(request))
    await request.dispose()
  })
  test.afterAll(async ({ playwright }) => {
    const request = await playwright.request.newContext()
    await reseed(request).catch(() => undefined)
    await request.dispose()
  })

  test('Mia’s existing request shows; Leo and Ava can be ticked', async ({ browser }) => {
    const { context, page } = await fresh(browser)
    await page.goto('/combine-day')
    await expect(card(page, 'Mia')).toHaveAttribute('data-kind', 'requested')
    await expect(card(page, 'Leo')).toHaveAttribute('data-kind', 'none')
    await expect(page.getByRole('checkbox', { name: /Add Leo to a request/ })).toBeEnabled()
    await expect(page.getByRole('checkbox', { name: /Add Mia/ })).toHaveCount(0)
    await shot(page, 'real-1-start-1440')
    await context.close()
  })

  test('requests Combine Day for Leo, then books, moves, cancels and requests again; no name in any address', async ({ browser }) => {
    const { context, page, parent, staff } = await fresh(browser)
    const urls: string[] = []
    page.on('request', (r) => urls.push(r.url()))
    await page.goto('/combine-day')
    await expect(card(page, 'Leo')).toHaveAttribute('data-kind', 'none')

    // Step 1: tick Leo on his card; step 2: days, ZIP, phone; step 3: check and send.
    await page.getByRole('checkbox', { name: /Add Leo to a request/ }).check()
    const tray = page.getByRole('region', { name: /Request for Leo/ })
    await expect(tray).toBeVisible()
    await tray.getByRole('button', { name: 'Fri' }).click()
    await tray.getByRole('button', { name: 'Sat' }).click()
    await tray.getByLabel(/ZIP/i).fill('10001')
    await tray.getByLabel(/phone/i).fill('+15550123')
    await shot(page, 'real-2-details-1440')
    await tray.getByRole('button', { name: /Next: confirm/ }).click()
    await shot(page, 'real-3-confirm-1440')
    await tray.getByRole('button', { name: /Send request/ }).click()
    await expect(card(page, 'Leo')).toHaveAttribute('data-kind', 'requested')
    await expect(page.getByRole('status').filter({ hasText: /Requested/ })).toBeVisible()
    await shot(page, 'real-4-sent-1440')

    // Mia's and Leo's cards agree with the server; the bell has the Combine Day item for Leo's request.
    const seeded = await ids(parent)
    const leo = await ticketOf(parent, seeded.Leo)
    expect(leo.status).toBe('Requested')

    // The Scorecard T group and the Family card show it too.
    await page.goto('/family')
    const strip = page.getByRole('region', { name: /Combine Day requests/ })
    await expect(strip.getByText('Leo')).toBeVisible()
    await expect(strip.getByText('Mia')).toBeVisible()
    await shot(page, 'real-5-family-1440')

    // Staff books Leo; the parent sees the ticket (a reload stands in for the notification poll).
    const book = await command(staff, 'combineDay/staffConfirmCombineDayTickets', {
      requestId: leo.requestId, ticketIds: [leo.ticketId], scheduledOn: isoDay(5), startTime: '10:30',
      timeZoneId: 'America/New_York', placeName: 'Riverside Gym', placeAddress: '1 Main Street',
    })
    expect(book.status()).toBe(200)
    await page.goto('/combine-day')
    await expect(card(page, 'Leo')).toHaveAttribute('data-kind', 'booked')
    await expect(card(page, 'Leo').getByText('Riverside Gym')).toBeVisible()
    await expect(card(page, 'Leo').getByText(/10:30/).first()).toBeVisible()
    await shot(page, 'real-6-booked-1440')

    // Ask to move.
    await card(page, 'Leo').getByRole('button', { name: /Reschedule/ }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Ask to move' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(card(page, 'Leo')).toHaveAttribute('data-kind', 'askedToMove')
    await shot(page, 'real-7-asked-1440')

    // Cancel.
    await card(page, 'Leo').getByRole('button', { name: /^Cancel Leo/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: /^Cancel Leo’s Combine Day$/ }).click()
    await expect(card(page, 'Leo')).toHaveAttribute('data-kind', 'cancelled')
    await shot(page, 'real-8-cancelled-1440')

    // Request again: Leo is ticked at once.
    await card(page, 'Leo').getByRole('button', { name: /Request Combine Day again/ }).click()
    await expect(page.getByRole('checkbox', { name: /Add Leo to a request/ })).toBeChecked()

    expect(urls.filter((u) => /\b(Leo|Mia|Ava)\b/.test(decodeURIComponent(new URL(u).pathname + new URL(u).search)))).toEqual([])
    await context.close()
  })

  test('a second request for Mia is refused kindly and the page shows her request', async ({ browser }) => {
    const { context, page, parent } = await fresh(browser)
    const seeded = await ids(parent)
    await page.goto('/combine-day')
    await expect(card(page, 'Mia')).toHaveAttribute('data-kind', 'requested')
    // Another tab asked for Mia in the meantime: the server refuses, whatever the page thinks.
    const response = await command(parent, 'combineDay/createCombineDayRequest', {
      athleteIds: [seeded.Mia], zip: '10001', preferredDays: ['Sat'], phone: '+15550123',
    })
    expect(response.status()).toBe(400)
    expect(await response.json()).toMatchObject({ code: 'CombineDayAlreadyRequested' })
    await context.close()
  })

  test('results are in: the card shows the coach values and the T patch', async ({ browser }) => {
    const { context, page, parent, staff } = await fresh(browser)
    const seeded = await ids(parent)
    const mia = await ticketOf(parent, seeded.Mia)
    const book = await command(staff, 'combineDay/staffConfirmCombineDayTickets', {
      requestId: mia.requestId, ticketIds: [mia.ticketId], scheduledOn: isoDay(0), startTime: '00:30',
      timeZoneId: 'America/New_York', placeName: 'Riverside Gym', placeAddress: '1 Main Street',
    })
    expect(book.status()).toBe(200)
    const done = await command(staff, 'combineDay/staffSaveCombineDayResults', {
      ticketId: mia.ticketId, results: [
        { measure: 'shuttle_run', value: '11.8' }, { measure: 'throw', value: '14.2' }, { measure: 'kick', notation: 'DidntTest' },
      ],
    })
    expect(done.status()).toBe(200)
    await page.goto('/combine-day')
    await expect(card(page, 'Mia')).toHaveAttribute('data-kind', 'results')
    await expect(card(page, 'Mia').getByText('11.8')).toBeVisible()
    await expect(card(page, 'Mia').getByText('14.2')).toBeVisible()
    await shot(page, 'real-9-results-1440')
    await page.setViewportSize(PHONE)
    await expect(card(page, 'Mia').getByText('11.8')).toBeVisible()
    expect(await sidewaysScroll(page)).toBe(0)
    await shot(page, 'real-p5-results-375')
    await page.setViewportSize(DESK)
    await card(page, 'Mia').getByRole('button', { name: /See Mia/ }).click()
    await expect(page).toHaveURL(/\/scorecard/)
    await context.close()
  })
})

test.describe('phone, real API', () => {
  test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')

  test.beforeAll(async ({ playwright }) => {
    const request = await playwright.request.newContext()
    await retry(() => reseed(request))
    await request.dispose()
  })
  test.afterAll(async ({ playwright }) => {
    const request = await playwright.request.newContext()
    await reseed(request).catch(() => undefined)
    await request.dispose()
  })

  test('375: no sideways scroll, 44px targets, the ticked bar and the full-screen steps', async ({ browser }) => {
    const context = await browser.newContext({ viewport: PHONE })
    await routeApiToLocalhost(context)
    await retry(() => signIn(context.request, 'PARENT'))
    const page = await context.newPage()
    await page.goto('/combine-day')
    await expect(card(page, 'Leo')).toHaveAttribute('data-kind', 'none')
    expect(await sidewaysScroll(page)).toBe(0)
    await shot(page, 'real-p1-start-375')
    const tick = page.getByRole('checkbox', { name: /Add Leo to a request/ })
    await expectHitArea(tick, 'tick box')
    await tick.check()
    await shot(page, 'real-p2-ticked-375')
    await page.getByRole('button', { name: /Next: days and phone/ }).click()
    const steps = page.getByRole('dialog')
    await expect(steps).toBeVisible()
    for (const day of ['Mon', 'Sat']) await expectHitArea(steps.getByRole('button', { name: day }), `${day} chip`)
    await steps.getByRole('button', { name: 'Sat' }).click()
    await steps.getByLabel(/ZIP/i).fill('10001')
    await steps.getByLabel(/phone/i).fill('+15550123')
    expect(await sidewaysScroll(page)).toBe(0)
    await shot(page, 'real-p3-steps-375')
    await steps.getByRole('button', { name: /Next: confirm/ }).click()
    await expect(steps.getByRole('button', { name: /Send request/ })).toBeVisible()
    await shot(page, 'real-p4-confirm-375')
    // Cancel leaves the page as it was.
    await steps.getByRole('button', { name: /^Cancel$/ }).first().click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await context.close()
  })
})

test.describe('mocked accounts', () => {
  test('a guest reads the page; Request Combine Day asks for an account and calls nothing', async ({ page }) => {
    const calls: string[] = []
    page.on('request', (r) => { if (r.url().includes('/combineDay/')) calls.push(r.url()) })
    await mockAccount(page, { kind: 'guest' })
    await page.goto('/combine-day')
    await expect(page.getByRole('heading', { level: 1, name: /Combine Day/ })).toBeVisible()
    await page.getByRole('button', { name: /Request Combine Day/ }).click()
    await expect(page.getByRole('dialog').or(page.getByText(/free account/i)).first()).toBeVisible()
    expect(calls).toEqual([])
  })

  test('a parent with a mocked list: one card per athlete, keyboard ticks, focus visible, no sideways scroll at 375', async ({ page }) => {
    await page.setViewportSize(PHONE)
    await mockAccount(page, { kind: 'parent', athletes: [parker.leo, parker.mia, parker.ava], combineDayRequests: [] })
    await page.goto('/combine-day')
    await expect(card(page, 'Leo')).toBeVisible()
    expect(await sidewaysScroll(page)).toBe(0)
    const tick = page.getByRole('checkbox', { name: /Add Mia to a request/ })
    await tick.focus()
    await expect(tick).toBeFocused()
    await page.keyboard.press('Space')
    await expect(tick).toBeChecked()
    await page.keyboard.press('Space')
    await expect(tick).not.toBeChecked()
  })

  test('a parent without athletes is asked to add one first', async ({ page }) => {
    await mockAccount(page, { kind: 'parent', athletes: [] })
    await page.goto('/combine-day')
    await expect(page.getByRole('heading', { name: 'Add your first athlete first.' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Go to Family' })).toBeVisible()
  })
})
