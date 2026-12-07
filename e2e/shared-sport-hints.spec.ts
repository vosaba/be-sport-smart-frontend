import { type APIRequestContext, expect, type Page, test } from '@playwright/test'

import { command, hasSeed, type SeedAccount, signIn, useLocalApi } from './seed'
import { mockAccount, parker, sidewaysScroll } from './support/mockAccount'

// G4-C6, the shared-sport hints under the Family cards, in a real browser.
// - The seed parent (Dana: Leo, Mia, Ava) is only READ, never reseeded here: each athlete's top 3 and top 5 are worked
//   out from the API's own answers (GetAthletes, EvaluateAthlete, GetSportCatalog), independently of the app's
//   ranking and hint code, and the page must show exactly the hints the rule gives.
// - The design's case (Leo and Mia share volleyball and rowing in their top 3, Ava shares nothing) runs on the made-up
//   Parker fixtures with the design's top fives (mocked athlete calls; the catalogue comes from the local API).
// HINT_SHOTS=<folder> saves the screenshots for the design check.

const DESK = { width: 1440, height: 900 }
const PHONE = { width: 375, height: 812 }

async function shot(page: Page, name: string, fullPage = false) {
  const dir = process.env.HINT_SHOTS
  if (!dir) return
  await page.waitForTimeout(250)
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage })
}

const hints = (page: Page) => page.getByRole('complementary', { name: 'A sport they share' })

async function openFamily(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize(size)
  await page.goto('/family')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 })
}

/** Signs in; once more after a second if the first try fails (another agent may be reseeding right then). */
async function signInRetry(request: APIRequestContext, account: SeedAccount) {
  try {
    await signIn(request, account)
  } catch {
    await new Promise((r) => setTimeout(r, 1000))
    await signIn(request, account)
  }
}

type Tops = { name: string; top3: string[]; top5: string[] }

/** Each athlete's top 3 and top 5 (competition ranks, ties at the edge kept; groups by their best position), from the API. */
async function topsOf(request: APIRequestContext): Promise<Tops[]> {
  const catalogue = await (await command(request, 'core/getSportCatalog', {})).json() as
    { sports: { key: string; computation: string | null; positions: { key: string }[] | null }[] }
  const list = ((await (await command(request, 'athletes/getAthletes', {})).json()) as
    { athletes: { athlete: { id: string; name: string; createdAt: string } }[] }).athletes.map((s) => s.athlete)
  list.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const out: Tops[] = []
  for (const athlete of list) {
    const evaluation = await (await command(request, 'athletes/evaluateAthlete', { athleteId: athlete.id })).json() as
      { sports: { name: string; result: unknown }[] }
    const score = (name: string) => {
      const raw = evaluation.sports.find((s) => s.name === name)?.result
      const n = typeof raw === 'string' ? Number(raw) : raw
      return typeof n === 'number' && Number.isFinite(n) ? n : null
    }
    const rows = catalogue.sports.map((s) => {
      const positions = (s.positions ?? []).map((p) => score(p.key)).filter((v): v is number => v !== null)
      return { key: s.key, score: s.computation ? score(s.computation) : positions.length ? Math.min(...positions) : null }
    }).filter((r): r is { key: string; score: number } => r.score !== null)
    const allEqual = rows.every((r) => r.score === rows[0]?.score)
    const ranked = allEqual ? [] : rows.map((r) => ({ ...r, rank: 1 + rows.filter((o) => o.score < r.score).length }))
      .sort((a, b) => a.rank - b.rank || (a.key < b.key ? -1 : 1))
    out.push({
      name: athlete.name,
      top3: ranked.filter((r) => r.rank <= 3).map((r) => r.key),
      top5: ranked.filter((r) => r.rank <= 5).map((r) => r.key),
    })
  }
  return out
}

/** README decision 5, written out again here: the sentences the page should show, in order. */
function expectedHints(tops: Tops[], name: (key: string) => string): string[] {
  const cards: { band: number; text: string }[] = []
  for (let i = 0; i < tops.length; i++) {
    for (let j = i + 1; j < tops.length; j++) {
      const [a, b] = [tops[i], tops[j]]
      const shared = a.top5.filter((k) => b.top5.includes(k))
      if (!shared.length) continue
      const t3 = shared.filter((k) => a.top3.includes(k) && b.top3.includes(k)).slice(0, 2)
      const sports = (t3.length ? t3 : [shared[0]]).map((k) => name(k).toLowerCase()).join(' and ')
      cards.push({ band: t3.length ? 3 : 5, text: `${a.name} and ${b.name} both have ${sports} in their top ${t3.length ? 3 : 5}.` })
    }
  }
  return cards.sort((x, y) => x.band - y.band).slice(0, 3).map((c) => c.text)
}

/** Display names from the runtime translations the app reads (sports.<key>.name), else the key in words. */
async function sportNames(request: APIRequestContext): Promise<(key: string) => string> {
  const response = await request.get('http://localhost:5175/localization/en/translate.json').catch(() => null)
  const json = response?.ok() ? await response.json() as { sports?: Record<string, { name?: string }> } : {}
  const groups: Record<string, string> = { football: 'Football', softball: 'Softball', stunt_cheer: 'Stunt Cheer' }
  return (key) => groups[key] ?? json.sports?.[key]?.name ?? key.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')
}

test.describe('seed parent (Dana), read only', () => {
  test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')

  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signInRetry(context.request, 'PARENT')
  })

  test('the hints follow the rule on the real top fives, under the cards; phone without links', async ({ page, context }) => {
    const tops = await topsOf(context.request)
    const name = await sportNames(context.request)
    const want = expectedHints(tops, name)
    test.info().annotations.push({ type: 'top fives', description: tops.map((t) => `${t.name}: ${t.top5.join(', ')} (top 3: ${t.top3.join(', ')})`).join(' · ') })
    test.info().annotations.push({ type: 'hints', description: want.join(' · ') || 'none' })

    await openFamily(page, DESK)
    await expect(hints(page).locator('b')).toHaveText(want)
    for (const [i, text] of want.entries()) {
      const [a, b] = text.split(' both have ')[0].split(' and ')
      const links = hints(page).nth(i).getByRole('link')
      await expect(links).toHaveCount(2)
      await expect(links.nth(0)).toHaveText(new RegExp(`^${a}’s `))
      await expect(links.nth(1)).toHaveText(new RegExp(`^${b}’s `))
      await expect(links.nth(0)).toHaveAttribute('href', /^\/standings\/[a-z0-9-]+$/)
    }
    if (want.length) {
      // Under the cards, never inside them.
      const below = await page.evaluate(() => {
        const list = document.querySelector('ul[aria-label="Athlete cards"]')!
        const hint = document.querySelector('aside[aria-label="A sport they share"]')!
        return !!(list.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING) && !list.contains(hint)
      })
      expect(below).toBe(true)
      await hints(page).first().scrollIntoViewIfNeeded()
    }
    const text = await page.locator('#root').innerText()
    expect(text).not.toMatch(/ahead of|better than|behind|best in the family|\bvs\b/i)
    await shot(page, 'app-1440-seed')

    await openFamily(page, PHONE)
    await expect(hints(page).locator('b')).toHaveText(want)
    await expect(hints(page).getByRole('link')).toHaveCount(0)
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    if (want.length) await hints(page).first().scrollIntoViewIfNeeded()
    await shot(page, 'app-375-seed')
  })

  test('a hint link opens that athlete’s sport in the standings with “Now showing …”', async ({ page, context }) => {
    const tops = await topsOf(context.request)
    const name = await sportNames(context.request)
    test.skip(expectedHints(tops, name).length === 0, 'the seed family shares no sport in their top fives')
    await openFamily(page, DESK)
    const link = hints(page).first().getByRole('link').nth(1)
    const label = (await link.textContent()) ?? ''
    const who = label.split('’s ')[0]
    const href = (await link.getAttribute('href'))!
    await link.click()
    await expect(page).toHaveURL(new RegExp(`${href}$`))
    await expect(page.getByText(`Now showing ${who}`)).toBeVisible()
  })
})

// The design's top fives (_src/dk.py LEO and MIA; _src/d_g2.py TOP5 for Ava), as raw entry results (lower is closer).
const DESIGN_SCORES: Record<string, Record<string, number>> = {
  'leo-id': { basketball: 1.52, volleyball: 2.1, rowing: 2.66, swimming: 2.9, team_handball: 3.1, golf: 5.2, tennis: 6 },
  'mia-id': { volleyball: 1.71, rowing: 2.48, tennis: 2.83, basketball: 3.9, swimming: 4.35, golf: 6 },
  'ava-id': { gymnastics: 1.4, diving: 1.9, stunt_cheer_flyer: 2.2, synchronized_swimming: 2.6, acrobatics_and_tumbling: 3, golf: 6 },
}

async function designFamily(page: Page) {
  await mockAccount(page, { kind: 'parent', athletes: [parker.leo, parker.mia, parker.ava], selected: 'ava-id' })
  await page.route('**/api/v1/athletes/evaluateAthlete', (route) => {
    const athleteId = route.request().postDataJSON()?.athleteId as string
    const scores = DESIGN_SCORES[athleteId] ?? {}
    return route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({
        athleteId, sports: Object.entries(scores).map(([name, result]) => ({ name, result })),
        metrics: [{ name: 'bmi', result: 17.3 }, { name: 'bmi_at_18', result: 20.6 }, { name: 'height_at_18', result: 165 }],
        sharpness: 61, profileWarnings: [],
      }),
    })
  })
}

test.describe('the design’s case (made-up Parkers, mocked athlete calls)', () => {
  test('1440: Leo and Mia share volleyball and rowing in their top 3; nothing for Ava; the links open each one’s volleyball', async ({ page }) => {
    await designFamily(page)
    await openFamily(page, DESK)
    await expect(hints(page)).toHaveCount(1)
    const hint = hints(page)
    await expect(hint.locator('b')).toHaveText('Leo and Mia both have volleyball and rowing in their top 3.')
    await expect(hint.getByText('Train together?')).toBeVisible()
    await expect(hint).not.toContainText('Ava')
    await expect(hint.getByRole('link')).toHaveText(['Leo’s volleyball', 'Mia’s volleyball'])
    await expect(hint.getByRole('link', { name: 'Mia’s volleyball' })).toHaveAttribute('href', '/standings/volleyball')
    await hint.scrollIntoViewIfNeeded()
    await shot(page, 'app-1440-design-case')
    await hint.screenshot({ path: process.env.HINT_SHOTS ? `${process.env.HINT_SHOTS}/app-1440-design-hint.png` : test.info().outputPath('hint.png') })

    await hint.getByRole('link', { name: 'Mia’s volleyball' }).click()
    await expect(page).toHaveURL(/\/standings\/volleyball$/)
    await expect(page.getByText('Now showing Mia')).toBeVisible()
  })

  test('375: the hint under the compact cards, without links; nothing scrolls sideways', async ({ page }) => {
    await designFamily(page)
    await openFamily(page, PHONE)
    const hint = hints(page)
    await expect(hint).toHaveCount(1)
    await expect(hint.locator('b')).toHaveText('Leo and Mia both have volleyball and rowing in their top 3.')
    await expect(hint.getByRole('link')).toHaveCount(0)
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await hint.scrollIntoViewIfNeeded()
    await shot(page, 'app-375-design-case')
    await hint.screenshot({ path: process.env.HINT_SHOTS ? `${process.env.HINT_SHOTS}/app-375-design-hint.png` : test.info().outputPath('hint.png') })
  })
})
