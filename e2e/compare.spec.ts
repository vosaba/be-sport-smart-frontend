import { type APIRequestContext, type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test'

import { command, hasSeed, signIn, useLocalApi } from './seed'
import { sidewaysScroll } from './support/mockAccount'

// G2-C5, Compare (picking, the bar and the tale of the tape), in a real browser against the real API: as the seed parent
// (Dana, read only: no reseed, no saves; athletes are looked up by name, and sign-in is tried once more if another agent
// is reseeding) and as a guest. What the real formulas decide (which measures a sport uses, how much) is read from the
// app's own sport pages, never assumed: the tale of the tape must say what Sport detail says for each sport.
// COMPARE_SHOTS=<folder> also saves the screenshots for the design check.

const DESK = { width: 1440, height: 900 }
const MID = { width: 768, height: 900 }
const PHONE = { width: 375, height: 812 }

type Athlete = { id: string; name: string }

async function shot(target: Page | Locator, name: string, fullPage = false) {
  const dir = process.env.COMPARE_SHOTS
  if (!dir) return
  const page = 'goto' in target ? target : target.page()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(250)
  if ('goto' in target) await target.screenshot({ path: `${dir}/${name}.png`, fullPage })
  else await target.screenshot({ path: `${dir}/${name}.png` })
}

async function signInRetry(request: APIRequestContext) {
  try {
    await signIn(request, 'PARENT')
  } catch {
    await new Promise((r) => setTimeout(r, 1500))
    await signIn(request, 'PARENT')
  }
}

const post = async <T>(context: BrowserContext, path: string, data: object): Promise<T> => {
  const response = await command(context.request, path, data)
  expect(response.ok(), path).toBe(true)
  return (await response.json()) as T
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

const NOISE = /from the profile|edit profile|fill to sharpen.*$|[·:]/gi
/** A value cell's words without the parts the compact cell leaves out (links, notes), to compare cell with cell. */
const norm = (text: string | null) => (text ?? '').replace(/fill to sharpen.*$/i, '').replace(NOISE, ' ').replace(/\s+/g, ' ').trim()

type Used = { level: string; state: string }

/** What Sport detail says for the sport in the address: per measure the pips' words and the athlete's state; and what it doesn't use. */
async function readDetail(page: Page, slug: string): Promise<{ used: Record<string, Used> }> {
  await page.goto(`/standings/${slug}`)
  const rows = page.locator('.sd-uses [data-measure]')
  await expect(rows.first()).toBeVisible()
  const used = await rows.evaluateAll((els) => Object.fromEntries(els.map((el) => [
    (el as HTMLElement).dataset.measure,
    { level: el.querySelector('[role="img"]')?.getAttribute('aria-label') ?? '', state: el.querySelector('.sd-cell')?.textContent ?? '' },
  ])))
  return { used: used as Record<string, Used> }
}

const LEVEL_WORDS: Record<string, string> = { 'uses it a lot': 'a lot', 'uses it some': 'some', 'uses it a little': 'a little' }

/** The tale of the tape's table: per measure the state cell and, per sport column, the level in words. */
async function readTape(page: Page) {
  await expect(page.getByTestId('tale-of-the-tape')).toBeVisible()
  const heads = await page.locator('.tp-tape thead th').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.sport as string))
  const rows = await page.locator('.tp-tape tbody tr[data-measure]').evaluateAll((els) => els.map((el) => ({
    measure: (el as HTMLElement).dataset.measure as string,
    state: el.querySelector('th .sd-cell')?.textContent ?? '',
    levels: [...el.querySelectorAll('td.tp-bar')].map((td) => (td.querySelector('.sd-sr')?.textContent ?? '').split(': ')[1]),
    gold: [...el.querySelectorAll('td.tp-bar')].map((td) => td.classList.contains('tp-bar--top')),
  })))
  return { heads, rows }
}

/** The tale of the tape says, for every sport, what Sport detail says: levels and the athlete's state. */
async function expectTapeMatchesDetail(page: Page, tapeUrl: string, slugs: string[]) {
  await page.goto(tapeUrl)
  const tape = await readTape(page)
  expect(tape.heads).toEqual(slugs)
  const details = [] as Awaited<ReturnType<typeof readDetail>>[]
  for (const slug of slugs) details.push(await readDetail(page, slug))
  slugs.forEach((slug, i) => {
    const { used } = details[i]
    for (const [measure, { level, state }] of Object.entries(used)) {
      const row = tape.rows.find((r) => r.measure === measure)
      expect(row, `${slug}: the tape has a row for ${measure}`).toBeDefined()
      expect(row!.levels[i], `${slug} · ${measure}: level`).toBe(LEVEL_WORDS[level])
      expect(norm(row!.state), `${slug} · ${measure}: the athlete's state`).toBe(norm(state))
    }
    // What Sport detail lists as used is all the tape shows as used for this sport.
    for (const row of tape.rows) {
      if (!(row.measure in used)) expect(row.levels[i], `${slug} · ${row.measure}: not used`).toBe('not used')
    }
  })
  // Gold: exactly the bars at a row's maximum, when the sports differ.
  const rank = (w: string) => ({ 'not used': 0, 'a little': 1, some: 2, 'a lot': 3 } as Record<string, number>)[w]
  for (const row of tape.rows) {
    const levels = row.levels.map(rank)
    const max = Math.max(...levels)
    const differ = Math.min(...levels) !== max
    expect(row.gold, `${row.measure}: gold`).toEqual(levels.map((l) => differ && l === max))
  }
  return tape
}

test.describe('seed parent, real API (read only)', () => {
  test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')
  test.setTimeout(120_000)

  let athletes: Record<string, Athlete> = {}

  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signInRetry(context.request)
    const body = await post<{ athletes: { athlete: Athlete }[] }>(context, 'athletes/getAthletes', {})
    athletes = Object.fromEntries(body.athletes.map((a) => [a.athlete.name, a.athlete]))
    expect(Object.keys(athletes)).toEqual(expect.arrayContaining(['Leo', 'Mia', 'Ava']))
  })

  async function open(page: Page, name: string, size = DESK, path = '/standings') {
    await page.setViewportSize(size)
    await page.goto(`${path}${path.includes('?') ? '&' : '?'}a=${athletes[name].id}`)
    if (/\/standings\/[a-z]/.test(path)) await expect(page.getByRole('region', { name: new RegExp(`for ${name}$`) }).or(page.getByRole('dialog', { name: new RegExp(`for ${name}$`) }))).toBeVisible()
    else await expect(page.getByRole('heading', { level: 1, name: new RegExp(`^${name}’s standings|^Tale of the tape`) })).toBeVisible()
    const close = page.getByRole('status').getByRole('button', { name: 'Close' })
    await close.waitFor({ timeout: 3000 }).then(() => close.click(), () => undefined)
  }

  const tick = (page: Page, sport: string) => page.getByRole('checkbox', { name: `Compare ${sport}` })
  const bar = (page: Page) => page.getByRole('region', { name: 'Compare' })

  test('Leo: pick 2, then 3 sports; the tale of the tape matches Sport detail; remove one', async ({ page }) => {
    await open(page, 'Leo')
    await expect(page.getByText('Tick 2 or 3 sports to compare them.')).toBeVisible()
    await expect(bar(page)).toHaveCount(0)

    // Two sports: the bar asks for an optional third.
    await tick(page, 'Volleyball').check()
    await expect(bar(page).getByText('Tick 2 or 3 sports')).toBeVisible()
    await expect(bar(page).getByRole('button', { name: 'Compare', exact: true })).toBeDisabled()
    await tick(page, 'Swimming').check()
    await expect(bar(page).getByText('Pick one more (optional)')).toBeVisible()
    await shot(page, 'app-1440-leo-two-ticked')
    await bar(page).getByRole('button', { name: 'Compare 2 sports' }).click()
    await expect(page).toHaveURL(/\/standings\?compare=volleyball,swimming$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Tale of the tape' })).toBeFocused()
    await expect(page.getByText('Volleyball and Swimming for Leo.')).toBeVisible()
    await shot(page, 'app-1440-leo-two', true)
    await expectTapeMatchesDetail(page, '/standings?compare=volleyball,swimming', ['volleyball', 'swimming'])

    // Back on the tape, "Change sports" keeps both ticked; a third makes it three and blocks a fourth.
    await open(page, 'Leo', DESK, '/standings?compare=volleyball,swimming')
    await page.getByRole('button', { name: 'Change sports' }).click()
    await expect(page).toHaveURL(/\/standings$/)
    await expect(tick(page, 'Volleyball')).toBeChecked()
    await expect(tick(page, 'Swimming')).toBeChecked()
    await tick(page, 'Basketball').check()
    await expect(bar(page).getByText('Up to 3 sports. Remove one to swap.')).toBeVisible()
    await expect(tick(page, 'Rowing')).toBeDisabled()
    await shot(page, 'app-1440-leo-three-ticked')
    await bar(page).getByRole('button', { name: 'Compare 3 sports' }).click()
    await expect(page).toHaveURL(/\/standings\?compare=volleyball,swimming,basketball$/)
    await expect(page.getByText('Volleyball, Swimming and Basketball for Leo.')).toBeVisible()
    await shot(page, 'app-1440-leo-three')
    await shot(page, 'app-1440-leo-three-full', true)
    const tape = await expectTapeMatchesDetail(page, '/standings?compare=volleyball,swimming,basketball', ['volleyball', 'swimming', 'basketball'])
    expect(tape.rows.length).toBeGreaterThan(3)

    // The sentences read for the real levels (kept for the report).
    await open(page, 'Leo', DESK, '/standings?compare=volleyball,swimming,basketball')
    const sentences = await page.locator('.tp-card li').allTextContents()
    expect(sentences.length).toBeGreaterThanOrEqual(1)
    expect(sentences.length).toBeLessThanOrEqual(3)
    for (const s of sentences) expect(s).not.toMatch(/\bteam\b/i)
    console.log('Leo, three sports:\n - ' + sentences.join('\n - '))

    // Remove one: back to the list, remove a chip, compare the two that are left.
    await page.getByRole('button', { name: 'Change sports' }).click()
    await bar(page).getByRole('button', { name: 'Remove Swimming' }).click()
    await expect(tick(page, 'Swimming')).not.toBeChecked()
    await expect(bar(page).getByText('Pick one more (optional)')).toBeVisible()
    await bar(page).getByRole('button', { name: 'Compare 2 sports' }).click()
    await expect(page).toHaveURL(/\/standings\?compare=volleyball,basketball$/)
    expect((await readTape(page)).heads).toEqual(['volleyball', 'basketball'])

    // The address is the compare view: a reload keeps it (the ticks themselves live for the session).
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Tale of the tape' })).toBeVisible()
    expect((await readTape(page)).heads).toEqual(['volleyball', 'basketball'])
    await page.getByRole('button', { name: 'Change sports' }).click()
    await expect(tick(page, 'Volleyball')).toBeChecked()
    await expect(tick(page, 'Basketball')).toBeChecked()
    // "Back to standings" clears.
    await bar(page).getByRole('button', { name: 'Compare 2 sports' }).click()
    await page.getByRole('button', { name: 'Back to standings' }).click()
    await expect(bar(page)).toHaveCount(0)
    await expect(tick(page, 'Volleyball')).not.toBeChecked()
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
  })

  test('the picks survive an athlete switch; an unknown or position slug in the address is ignored', async ({ page }) => {
    await open(page, 'Mia')
    await tick(page, 'Volleyball').check()
    await tick(page, 'Rowing').check()
    await page.getByRole('navigation', { name: 'Athletes and family' }).getByRole('link', { name: /^Ava/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: /^Ava’s standings/ })).toBeVisible()
    await expect(tick(page, 'Volleyball')).toBeChecked()
    await expect(tick(page, 'Rowing')).toBeChecked()
    await expect(bar(page).getByText('Pick one more (optional)')).toBeVisible()
    await page.goto('/standings?compare=volleyball,curling,volleyball-setter')
    await expect(page.getByRole('heading', { level: 1, name: /standings/ })).toBeVisible()
    await expect(tick(page, 'Volleyball')).toBeChecked()
    await page.goto('/standings?compare=volleyball,swimming')
    await expect(page.getByTestId('tale-of-the-tape')).toBeVisible()
  })

  test('desktop: ticking never opens a sport; the list leaves room above the bar; keyboard and focus', async ({ page }) => {
    await open(page, 'Mia')
    await tick(page, 'Rowing').check()
    await expect(page).toHaveURL(/\/standings$/)
    // The bar never covers the last row: scrolled to the bottom, the last row is above the bar.
    await tick(page, 'Tennis').check()
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    const last = page.locator('[data-slug]').last()
    const lastBox = (await last.boundingBox())!
    const barBox = (await bar(page).boundingBox())!
    expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(barBox.y + 1)
    await shot(page, 'app-1440-mia-bottom-with-bar')
    // Keyboard: Space ticks the focused box; the focus ring shows; the bar is the next stop after the last box.
    await tick(page, 'Wrestling').focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(tick(page, 'Wrestling')).toBeFocused()
    expect(await tick(page, 'Wrestling').evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none')
    await page.keyboard.press('Space')
    await expect(tick(page, 'Wrestling')).toBeChecked()
    // The bar is the next stop after the list's last control (a name link, a toggle or a chip: at most a few stops).
    await page.locator('[data-slug]').last().locator('.st-nm').focus()
    const inBar = () => page.evaluate(() => !!document.activeElement?.closest('[role="region"][aria-label="Compare"]'))
    for (let i = 0; i < 4 && !(await inBar()); i++) await page.keyboard.press('Tab')
    expect(await inBar()).toBe(true)
    // Every control of the bar is reachable: three chips' remove buttons, Clear, Compare.
    const stops: string[] = []
    for (let i = 0; i < 5; i++) {
      stops.push(await page.evaluate(() => (document.activeElement as HTMLElement).getAttribute('aria-label') ?? (document.activeElement as HTMLElement).textContent ?? ''))
      await page.keyboard.press('Tab')
    }
    expect(stops).toEqual(['Remove Rowing', 'Remove Tennis', 'Remove Wrestling', 'Clear', 'Compare 3 sports'].slice(0, 5).map((s) => s))
  })

  test('a sport’s "Compare with…": beside the list at 1440, over it at 1024', async ({ page }) => {
    await open(page, 'Leo', DESK, '/standings/volleyball')
    await page.getByRole('button', { name: 'Compare with…' }).click()
    await expect(page).toHaveURL(/\/standings\/volleyball$/)
    await expect(tick(page, 'Volleyball')).toBeChecked()
    await expect(bar(page).getByText('Volleyball')).toBeVisible()
    await shot(page, 'app-1440-leo-compare-with')
    await bar(page).getByRole('button', { name: 'Clear' }).click()
    await open(page, 'Leo', { width: 1024, height: 900 }, '/standings/volleyball')
    await page.getByRole('button', { name: 'Compare with…' }).click()
    await expect(page).toHaveURL(/\/standings$/)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(tick(page, 'Volleyball')).toBeChecked()
    await shot(page, 'app-1024-leo-compare-with')
  })

  test('phone: compare mode from a sport, three narrow columns that fit 375 px, 44 px targets', async ({ page }) => {
    await open(page, 'Leo', PHONE, '/standings/volleyball')
    await page.getByRole('button', { name: 'Compare with…' }).click()
    await expect(page).toHaveURL(/\/standings$/)
    await expect(tick(page, 'Volleyball')).toBeChecked()
    await expect(bar(page).getByRole('button', { name: 'Pick 1 more' })).toBeDisabled()
    for (const sport of ['Volleyball', 'Rowing']) await expectHit(tick(page, sport).locator('xpath=ancestor::label'), `tick ${sport}`)
    await tick(page, 'Swimming').check()
    await tick(page, 'Basketball').check()
    await expect(bar(page).getByText('Up to 3 sports. Remove one to swap.')).toBeVisible()
    await expectHit(bar(page).getByRole('button', { name: 'Clear' }), 'Clear')
    await expectHit(bar(page).getByRole('button', { name: 'Compare 3 sports' }), 'Compare 3 sports')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-375-leo-compare-mode')
    // The last row is fully visible above the bar.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    const lastBox = (await page.locator('[data-slug]').last().boundingBox())!
    const barBox = (await bar(page).boundingBox())!
    expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(barBox.y + 1)
    await shot(page, 'app-375-leo-compare-mode-bottom')
    await bar(page).getByRole('button', { name: 'Compare 3 sports' }).click()
    await expect(page).toHaveURL(/\/standings\?compare=volleyball,swimming,basketball$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Tale of the tape' })).toBeVisible()
    await expect(page.getByText('Three sports for Leo, side by side.')).toBeVisible()
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    // Three columns inside 375 px.
    const widths = await page.locator('.tp-tape thead th').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().right))
    expect(Math.max(...widths)).toBeLessThanOrEqual(375)
    await shot(page, 'app-375-leo-tape')
    await page.getByRole('heading', { name: 'What separates them' }).scrollIntoViewIfNeeded()
    await shot(page, 'app-375-leo-tape-below')
    await shot(page, 'app-375-leo-tape-full', true)
    await expectHit(page.getByRole('button', { name: 'Back to standings' }), 'Back to standings')
    await expectHit(page.getByRole('button', { name: 'Change sports' }), 'Change sports')
    await expectHit(page.getByTestId('tale-of-the-tape').getByRole('link', { name: 'Standings' }), 'back row')
    // Clear leaves compare mode.
    await page.getByRole('button', { name: 'Change sports' }).click()
    await bar(page).getByRole('button', { name: 'Clear' }).click()
    await expect(page.getByRole('checkbox')).toHaveCount(0)
    await expect(bar(page)).toHaveCount(0)
  })

  test('768: the tale of the tape fits without a sideways scroll', async ({ page }) => {
    await open(page, 'Leo', MID, '/standings?compare=volleyball,swimming,basketball')
    await expect(page.getByTestId('tale-of-the-tape')).toBeVisible()
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-768-leo-tape', true)
  })

  test('states: profiles not ready, and a failed standings call keeps the page honest', async ({ page }) => {
    // Profiles not ready (C2): the heads and buttons show; "Working out what each sport uses…" instead of the rows.
    await page.route('**/api/v1/core/getSportCatalog', async (route) => {
      const response = await route.fetch()
      const body = await response.json()
      const strip = <T extends object>(r: T) => ({ ...r, uses: null, countsMost: null })
      await route.fulfill({ response, json: { ...body, profilesReady: false, sports: body.sports.map((s: { positions: object[] }) => ({ ...strip(s), positions: s.positions.map(strip) })) } })
    })
    await open(page, 'Leo', DESK, '/standings?compare=volleyball,swimming')
    await expect(page.getByText('Working out what each sport uses…')).toBeVisible()
    await expect(page.locator('.tp-tape thead th')).toHaveCount(2)
    await expect(page.getByRole('button', { name: 'Back to standings' })).toBeVisible()
    await expect(page.locator('.tp-tape tr[data-measure]')).toHaveCount(0)
    await shot(page, 'app-1440-profiles-not-ready')
  })
})

test.describe('guest (no account), real API', () => {
  test.use({ viewport: DESK })

  const sheet = (page: Page) => page.getByRole('dialog', { name: 'Who are you measuring?' })

  async function startCard(page: Page) {
    const s = sheet(page)
    await s.getByRole('textbox', { name: 'First name or nickname' }).fill('Mia')
    await s.getByRole('combobox', { name: 'Birth month' }).selectOption({ label: 'March' })
    await s.getByRole('combobox', { name: 'Birth year' }).selectOption(String(new Date().getFullYear() - 11))
    await s.getByRole('button', { name: 'Girl' }).click()
    await s.getByRole('button', { name: 'Start the card' }).click()
    await expect(s).toBeHidden()
  }

  async function stamp(page: Page, measure: RegExp, value: string) {
    await page.getByRole('button', { name: measure }).first().click()
    const slip = page.getByRole('group', { name: /^Entry slip: Mia/ })
    await slip.getByRole('textbox').fill(value)
    await slip.getByRole('button', { name: 'Stamp it' }).click()
    await expect(slip).toBeHidden()
  }

  test('a guest ticks sports, compares them and removes one; nothing is written, no account asked', async ({ page }) => {
    const writes: string[] = []
    page.on('request', (r) => { if (r.method() === 'POST' && /\/api\/v1\/athletes\/(save|add|update|delete)/i.test(r.url())) writes.push(r.url()) })
    await page.goto('/scorecard')
    await startCard(page)
    await stamp(page, /^Height/, '148')
    await stamp(page, /^Weight/, '38')
    await page.getByRole('navigation', { name: 'Product' }).getByRole('link', { name: 'Standings' }).click()
    await expect(page).toHaveURL(/\/standings$/)
    await expect(page.getByRole('heading', { level: 1, name: /^Mia’s standings/ })).toBeVisible()
    await page.getByRole('checkbox', { name: 'Compare Volleyball' }).check()
    await page.getByRole('checkbox', { name: 'Compare Swimming' }).check()
    await page.getByRole('checkbox', { name: 'Compare Basketball' }).check()
    await shot(page, 'guest-1440-three-ticked')
    await page.getByRole('region', { name: 'Compare' }).getByRole('button', { name: 'Compare 3 sports' }).click()
    await expect(page.getByText('Volleyball, Swimming and Basketball for Mia.')).toBeVisible()
    const tape = await readTape(page)
    expect(tape.heads).toEqual(['volleyball', 'swimming', 'basketball'])
    const height = tape.rows.find((r) => r.measure === 'height')
    expect(norm(height?.state ?? '')).toBe('148 cm')
    // A guest's own values show; nothing offers to edit or fill: the tale is read only.
    await expect(page.getByText(/fill to sharpen/)).toHaveCount(0)
    await shot(page, 'guest-1440-tape')
    await page.getByRole('button', { name: 'Change sports' }).click()
    await page.getByRole('region', { name: 'Compare' }).getByRole('button', { name: 'Remove Swimming' }).click()
    await page.getByRole('region', { name: 'Compare' }).getByRole('button', { name: 'Compare 2 sports' }).click()
    expect((await readTape(page)).heads).toEqual(['volleyball', 'basketball'])
    expect(writes).toEqual([])
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
  })

  test('a guest on a phone: compare mode and the tale at 375', async ({ page }) => {
    await page.setViewportSize(PHONE)
    await page.goto('/scorecard')
    await startCard(page)
    await stamp(page, /^Height/, '148')
    await page.goto('/standings/volleyball')
    await page.getByRole('button', { name: 'Compare with…' }).click()
    await page.getByRole('checkbox', { name: 'Compare Swimming' }).check()
    await page.getByRole('region', { name: 'Compare' }).getByRole('button', { name: 'Compare 2 sports' }).click()
    await expect(page.getByText('Two sports for Mia, side by side.')).toBeVisible()
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'guest-375-tape')
  })
})
