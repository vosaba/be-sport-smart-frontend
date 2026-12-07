import { type APIRequestContext, type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test'

import { command, hasSeed, reseed, type SeedAccount, signIn, useLocalApi } from './seed'
import { sidewaysScroll } from './support/mockAccount'

// G4-C5, the Family page, in a real browser against the local API.
// - The seed parent (Dana: Leo, Mia, Ava) is only READ: the expected top sport, rank and sharpness of each card are
//   worked out here from the API's own answers (GetAthletes, EvaluateAthlete, GetSportCatalog), independently of the
//   app's ranking code.
// - The second seed parent (new.parent) is WRITTEN: the empty state, then one athlete (Profile) and two (with the add
//   tile). So the file reseeds before it starts and again when it ends.
// FAMILY_SHOTS=<folder> saves the screenshots for the design check.

const DESK = { width: 1440, height: 900 }
const PHONE = { width: 375, height: 812 }

test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')
test.describe.configure({ mode: 'serial' })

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

/** Signs in; once more after a second if the first try fails (another agent may be reseeding right then). */
async function signInRetry(request: APIRequestContext, account: SeedAccount) {
  try {
    await signIn(request, account)
  } catch {
    await new Promise((r) => setTimeout(r, 1000))
    await signIn(request, account)
  }
}

async function shot(page: Page, name: string, fullPage = false) {
  const dir = process.env.FAMILY_SHOTS
  if (!dir) return
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity))
  await page.waitForTimeout(200)
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage })
}

/** The hit area of a control: its box, or its ::before layer when that is larger (.vh-hit, small MUI buttons). */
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

type AthleteRow = { id: string; name: string; plays: { sport: string; position: string | null }[]; createdAt: string }
type Summary = { athlete: AthleteRow; latest: { sharpness: number } }

async function athletesOf(request: APIRequestContext): Promise<Summary[]> {
  const response = await command(request, 'athletes/getAthletes', {})
  expect(response.ok()).toBe(true)
  return ((await response.json()) as { athletes: Summary[] }).athletes
}

/** What a card should show, worked out from the API: the No. 1 row and the first played sport's competition rank. */
async function expected(request: APIRequestContext, athlete: AthleteRow) {
  const catalogue = await (await command(request, 'core/getSportCatalog', {})).json() as
    { total: number; sports: { key: string; computation: string | null; positions: { key: string }[] | null }[] }
  const evaluation = await (await command(request, 'athletes/evaluateAthlete', { athleteId: athlete.id })).json() as
    { sports: { name: string; result: unknown }[]; sharpness: number }
  const score = (name: string) => {
    const raw = evaluation.sports.find((s) => s.name === name)?.result
    const n = typeof raw === 'string' ? Number(raw) : raw
    return typeof n === 'number' && Number.isFinite(n) ? n : null
  }
  const rows = catalogue.sports.map((s) => {
    const own = s.computation ? score(s.computation) : null
    const positions = (s.positions ?? []).map((p) => score(p.key)).filter((v): v is number => v !== null)
    return { key: s.key, score: own ?? (s.computation ? null : positions.length ? Math.min(...positions) : null) }
  }).filter((r): r is { key: string; score: number } => r.score !== null)
  const sorted = [...rows].sort((a, b) => a.score - b.score || (a.key < b.key ? -1 : 1))
  const rankOf = (key: string) => {
    const row = rows.find((r) => r.key === key)
    return row ? 1 + rows.filter((r) => r.score < row.score).length : null
  }
  const played = athlete.plays[0]?.sport ?? null
  return { no1: sorted[0]?.key ?? null, played, playedRank: played ? rankOf(played) : null, total: catalogue.total }
}

/** Display names from the runtime translations the app reads (sports.<key>.name), else the key in words. */
async function sportNames(request: APIRequestContext): Promise<(key: string) => string> {
  const response = await request.get('http://localhost:5175/localization/en/translate.json').catch(() => null)
  const json = response?.ok() ? await response.json() as { sports?: Record<string, { name?: string }> } : {}
  const groups: Record<string, string> = { football: 'Football', softball: 'Softball', stunt_cheer: 'Stunt Cheer' }
  return (key) => groups[key] ?? json.sports?.[key]?.name ?? key.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')
}

const cards = (page: Page) => page.getByRole('list', { name: 'Athlete cards' }).getByRole('article')
const card = (page: Page, name: string) => page.getByRole('article', { name })

async function openFamily(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize(size)
  await page.goto('/family')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

async function waitForCards(page: Page) {
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 })
}

test.describe('seed parent (Dana), read only', () => {
  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signInRetry(context.request, 'PARENT')
  })

  test('1440: three cards in family order, each with its own top sport, played rank and sharpness; no sibling comparison', async ({ page, context }) => {
    const list = await athletesOf(context.request)
    const byName = Object.fromEntries(list.map((s) => [s.athlete.name, s]))
    const name = await sportNames(context.request)
    await openFamily(page, DESK)
    await expect(page.getByRole('heading', { level: 1, name: 'My athletes' })).toBeVisible()
    await expect(page.getByText('Leo, Mia and Ava. Each has their own card, colour and standings.')).toBeVisible()
    await waitForCards(page)
    await expect(cards(page).getByRole('heading', { level: 3 })).toHaveText(['Leo', 'Mia', 'Ava'])

    for (const who of ['Leo', 'Mia', 'Ava']) {
      const summary = byName[who]
      const want = await expected(context.request, summary.athlete)
      const c = card(page, who)
      await expect(c.getByRole('img', { name: new RegExp(`^Sharpness ${summary.latest.sharpness} out of 100`) })).toBeVisible()
      expect(want.no1, `${who} has a No. 1`).not.toBeNull()
      await expect(c.getByText(name(want.no1!), { exact: true }).first()).toBeVisible()
      await expect(c.getByText(`Plays ${name(want.played!).toLowerCase()}`)).toBeVisible()
      await expect(c.getByText(`No. ${want.playedRank} of ${want.total}`)).toBeVisible()
    }
    await expect(card(page, 'Leo').getByText('14 · Boy · born March 2012')).toBeVisible()
    await expect(card(page, 'Mia').getByText('11 · Girl · born August 2015')).toBeVisible()
    await expect(card(page, 'Ava').getByText('9 · Girl · born January 2017')).toBeVisible()

    // Next steps: Ava has home boxes left; Leo requests Combine Day; Mia's request is open in the seed (G5-C8).
    await expect(card(page, 'Ava').getByText('5 home boxes left, 1 “not sure”. About ten minutes with a tape measure.', { exact: false })).toBeVisible()
    await expect(card(page, 'Ava').getByRole('button', { name: 'Open Ava’s scorecard' })).toBeVisible()
    await expect(card(page, 'Leo').getByRole('link', { name: 'Request Combine Day' })).toHaveAttribute('href', `/combine-day?a=${byName.Leo.athlete.id}`)
    await expect(card(page, 'Mia').getByText(/Combine Day requested/)).toBeVisible()
    await expect(card(page, 'Mia').getByRole('link', { name: 'Request Combine Day' })).toHaveCount(0)
    const text = await page.locator('main, #root').first().innerText()
    expect(text).not.toMatch(/ahead of|better than|behind|best in the family|\bvs\b/i)
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-1440-family-three', true)
  })

  test('“Scorecard” on Leo’s card opens his scorecard with “Now showing Leo”', async ({ page, context }) => {
    const ava = (await athletesOf(context.request)).find((s) => s.athlete.name === 'Ava')!.athlete
    // Ava is the current athlete when the page opens, so choosing Leo is a switch.
    await page.goto('/scorecard?a=' + ava.id)
    await expect(page.getByRole('heading', { level: 1, name: 'Ava’s tryout scorecard' })).toBeVisible()
    await openFamily(page, DESK)
    await card(page, 'Leo').getByRole('button', { name: 'Leo’s scorecard' }).click()
    await expect(page).toHaveURL(/\/scorecard$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Leo’s tryout scorecard' })).toBeVisible()
    await expect(page.getByText('Now showing Leo')).toBeVisible()
  })

  test('Request Combine Day goes to /combine-day with Leo preselected: no switch, no toast', async ({ page }) => {
    await openFamily(page, DESK)
    await waitForCards(page)
    await card(page, 'Leo').getByRole('link', { name: 'Request Combine Day' }).click()
    await expect(page).toHaveURL(/\/combine-day$/)
    await expect(page.getByText(/^Now showing/)).toHaveCount(0)
  })

  test('keyboard: Add athlete, then Edit, the next step and Scorecard per card; Edit opens “Edit Leo” and Escape returns focus', async ({ page }) => {
    await openFamily(page, DESK)
    await waitForCards(page)
    await page.getByRole('button', { name: 'Add athlete' }).focus()
    const order: string[] = []
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab')
      order.push(await page.evaluate(() => {
        const el = document.activeElement as HTMLElement
        return el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.tagName
      }))
    }
    // G6-C6: Leo, 14, also has the read-only link button after his scorecard ("Share…" or, while a link is on, "Manage…").
    expect(order.map((name) => (/read-only link/.test(name) ? 'read-only link' : name)))
      .toEqual(['Edit Leo', 'Request Combine Day', 'Leo’s scorecard', 'read-only link', 'Edit Mia'])
    for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+Tab')
    await expect(page.getByRole('button', { name: 'Edit Leo' })).toBeFocused()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog', { name: 'Edit Leo' })
    await expect(dialog).toBeVisible()
    await shot(page, 'app-1440-edit-leo-from-family')
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('button', { name: 'Edit Leo' })).toBeFocused()
    // Add athlete opens the form; Cancel leaves the family as it was.
    await page.getByRole('button', { name: 'Add athlete' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Add athlete' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Add athlete' })).toBeFocused()
  })

  test('375: compact cards, nothing scrolls sideways, 44 px hit areas; a card opens that scorecard with “Now showing Mia”', async ({ page }) => {
    await openFamily(page, PHONE)
    await waitForCards(page)
    await expect(page.getByRole('heading', { level: 1, name: 'My athletes' })).toBeVisible()
    await expect(cards(page)).toHaveCount(3)
    await expect(card(page, 'Leo').getByText('14 · plays volleyball')).toBeVisible()
    await expect(card(page, 'Ava').getByText('Fill the home boxes')).toBeVisible()
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-375-family')
    await shot(page, 'app-375-family-full', true)
    await expectHitArea(page.getByRole('button', { name: 'Add', exact: true }), 'Add')
    for (const who of ['Leo', 'Mia', 'Ava']) {
      await expectHitArea(card(page, who).getByRole('button', { name: `Edit ${who}` }), `Edit ${who}`)
      await expectHitArea(card(page, who), `${who}’s card`)
    }
    // The whole card is the link: a tap on the patches row (inside the card, below the name) opens Mia's scorecard.
    const patches = await card(page, 'Mia').getByRole('group', { name: 'Letter patches' }).boundingBox()
    const box = await card(page, 'Mia').boundingBox()
    await card(page, 'Mia').click({ position: { x: patches!.x - box!.x + 20, y: patches!.y - box!.y + 10 } })
    await expect(page).toHaveURL(/\/scorecard$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Mia’s tryout scorecard' })).toBeVisible()
    await expect(page.getByText('Now showing Mia')).toBeVisible()
  })

  test('Combine Day waiting phase (G5 not built: the dev stub status, which applies to every athlete) at 1440 and 375', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bss.dev.combineDayStatus', JSON.stringify({ state: 'requested', requestedOn: '2026-12-05' })))
    await openFamily(page, DESK)
    await waitForCards(page)
    const mia = card(page, 'Mia')
    await expect(mia.getByText('Combine Day requested on 5 Dec. We’ll contact you within 2 days.')).toBeVisible()
    await expect(mia.getByRole('link', { name: 'View request' })).toHaveAttribute('href', '/combine-day')
    // Ava still has home boxes left: row 1 comes first.
    await expect(card(page, 'Ava').getByText('Fill the home boxes.')).toBeVisible()
    await shot(page, 'app-1440-family-requested-stub')
    await openFamily(page, PHONE)
    await waitForCards(page)
    await expect(card(page, 'Mia').getByText('We’ll contact you.')).toBeVisible()
    await shot(page, 'app-375-family-requested-stub')
  })

  test('375: the pencil opens “Edit Ava” as a sheet; Cancel', async ({ page }) => {
    await openFamily(page, PHONE)
    await card(page, 'Ava').getByRole('button', { name: 'Edit Ava' }).click()
    const sheet = page.getByRole('dialog', { name: 'Edit Ava' })
    await expect(sheet).toBeVisible()
    await sheet.getByRole('button', { name: 'Cancel' }).last().click()
    await expect(sheet).toBeHidden()
    await expect(page).toHaveURL(/\/family$/)
  })
})

/** Removes every athlete of the signed-in parent (new.parent only). */
async function clearAthletes(context: BrowserContext) {
  for (const s of await athletesOf(context.request)) {
    await command(context.request, 'athletes/deleteAthlete', { athleteId: s.athlete.id, cancelOpenCombineDay: true })
  }
}

type Kid = { name: string; birthYear: number; birthMonth: number; gender: 'Male' | 'Female'; colour: string; plays: { sport: string; position: string | null }[] }
const MIA: Kid = { name: 'Mia', birthYear: 2015, birthMonth: 8, gender: 'Female', colour: 'red', plays: [{ sport: 'volleyball', position: null }] }
const AVA: Kid = { name: 'Ava', birthYear: 2017, birthMonth: 1, gender: 'Female', colour: 'green', plays: [{ sport: 'swimming', position: null }] }

/** Creates an athlete for new.parent with the home values of Dana's athlete of the same name (read from Dana first). */
async function addLikeDana(context: BrowserContext, kid: Kid, values: { measure: string; value: string | null; notation: string | null; measuredOn: string | null; source: string }[]) {
  const created = await command(context.request, 'athletes/createAthlete', { ...kid, consentVersion: 'placeholder' })
  expect(created.ok()).toBe(true)
  const { id } = await created.json() as { id: string }
  const home = values.filter((v) => v.source === 'Home' && v.measuredOn)
    .map((v) => ({ measure: v.measure, measuredOn: v.measuredOn, ...(v.notation ? { notation: v.notation } : { value: v.value }) }))
  if (home.length) {
    const saved = await command(context.request, 'athletes/saveAthleteValues', { athleteId: id, values: home })
    expect(saved.ok(), await saved.text()).toBe(true)
  }
  return id
}

test.describe('second seed parent (new.parent): no athlete, one, two', () => {
  const danaValues: Record<string, { measure: string; value: string | null; notation: string | null; measuredOn: string | null; source: string }[]> = {}

  test.beforeAll(async ({ playwright }) => {
    // Dana's Mia and Ava values, read once, so new.parent's athletes look like the design's.
    const request = await playwright.request.newContext()
    await signInRetry(request, 'PARENT')
    for (const s of await athletesOf(request)) {
      const r = await command(request, 'athletes/getAthleteValues', { athleteId: s.athlete.id })
      danaValues[s.athlete.name] = ((await r.json()) as { latest: typeof danaValues[string] }).latest
    }
    await request.dispose()
  })

  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signInRetry(context.request, 'NEW_PARENT')
    await clearAthletes(context)
  })

  test('no athlete: G4-C4’s “Name your first athlete” page at 1440 and 375 (the form inline, no dialog); nothing is added until Save', async ({ page, context }) => {
    for (const [size, suffix] of [[DESK, '1440'], [PHONE, '375']] as const) {
      await openFamily(page, size)
      await expect(page.getByRole('heading', { level: 1, name: 'Name your first athlete' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'My athletes' })).toHaveCount(0)
      const form = page.getByRole('form', { name: 'Your first athlete' })
      await expect(form.getByRole('textbox', { name: 'Name' })).toBeVisible()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      if (size === PHONE) await expect(form.getByRole('button', { name: 'Next: plays and colour' })).toBeDisabled()
      else await expect(form.getByRole('button', { name: 'Save athlete' })).toBeDisabled()
      expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
      await shot(page, `app-${suffix}-family-empty`)
    }
    expect(await athletesOf(context.request)).toHaveLength(0)
  })

  test('one athlete: “Mia’s profile” with her card and the quiet add line, at 1440 and 375', async ({ page, context }) => {
    await addLikeDana(context, MIA, danaValues.Mia ?? [])
    await openFamily(page, DESK)
    await expect(page.getByRole('heading', { level: 1, name: 'Mia’s profile' })).toBeVisible()
    await expect(page.getByText('Her card, and the account that looks after it.')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'My athletes' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/family')
    await waitForCards(page)
    await expect(card(page, 'Mia').getByText('Plays volleyball')).toBeVisible()
    await expect(page.getByText('Another athlete in the family?')).toBeVisible()
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-1440-profile')
    await page.getByRole('button', { name: 'Add athlete' }).click()
    await expect(page.getByRole('dialog', { name: 'Add athlete' })).toBeVisible()
    await page.keyboard.press('Escape')

    await openFamily(page, PHONE)
    await expect(page.getByRole('heading', { level: 1, name: 'Mia’s profile' })).toBeVisible()
    await waitForCards(page)
    await expect(card(page, 'Mia').getByText('11 · plays volleyball')).toBeVisible()
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await expectHitArea(page.getByRole('button', { name: 'Add athlete' }), 'Add athlete (quiet line)')
    await shot(page, 'app-375-profile')
  })

  test('two athletes: “Mia and Ava. Each has her own card…” and the “Add another athlete” tile', async ({ page, context }) => {
    await addLikeDana(context, MIA, danaValues.Mia ?? [])
    await addLikeDana(context, AVA, danaValues.Ava ?? [])
    await openFamily(page, DESK)
    await expect(page.getByText('Mia and Ava. Each has her own card, colour and standings.')).toBeVisible()
    await waitForCards(page)
    await expect(cards(page).getByRole('heading', { level: 3 })).toHaveText(['Mia', 'Ava'])
    const tile = page.getByRole('button', { name: /Add another athlete/ })
    await expect(tile).toBeVisible()
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-1440-family-two')
    await tile.click()
    await expect(page.getByRole('dialog', { name: 'Add athlete' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(tile).toBeFocused()
    expect((await athletesOf(context.request)).map((s) => s.athlete.name)).toEqual(['Mia', 'Ava'])
  })
})
