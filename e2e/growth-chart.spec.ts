import { expect, type Locator, type Page, test } from '@playwright/test'

import { command, hasSeed, signIn, useLocalApi } from './seed'

// G3-C2 acceptance: the height chart in a real browser, on the development-only /dev/growth page, at 1440 and 375.
// - Ava's and Mia's charts from the seed (real API, read only: no reseed, no saves), looked up by name; sign-in is
//   retried once (another run may reseed).
// - The chart's states on the design's numbers (the gallery), each at both widths: labels inside the drawing and
//   apart, nothing scrolls sideways at 375.
// GROWTH_SHOTS=<folder> also saves the screenshots for the design check.

const DESK = { width: 1440, height: 900 }
const PHONE = { width: 375, height: 812 }
const STATES = ['history', 'one', 'one-not-due', 'none', 'coach', 'week', 'teen', 'adult']

async function shot(target: Locator, name: string) {
  const dir = process.env.GROWTH_SHOTS
  if (dir) await target.screenshot({ path: `${dir}/${name}.png` })
}

/** Every pair of chart labels (latest, end, today) must not overlap; all must sit inside the svg's box. */
async function expectLabelsApart(chart: Locator, what: string) {
  const result = await chart.locator('svg[data-testid="height-chart"]').evaluate((svg) => {
    const rect = svg.getBoundingClientRect()
    const boxes = [...svg.querySelectorAll('.gc-label, [data-mark="today"] text')].map((g) => {
      const r = (g as SVGGraphicsElement).getBoundingClientRect()
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, what: g.getAttribute('class') ?? 'today' }
    })
    const ticks = [...svg.querySelectorAll('[data-tick="x"] text')].map((t) => t.getBoundingClientRect())
    const clash: string[] = []
    for (let i = 0; i < boxes.length; i++) {
      const a = boxes[i]
      if (a.left < rect.left - 1 || a.right > rect.right + 1) clash.push(`${a.what} outside the chart`)
      for (const t of ticks) if (a.left < t.right && t.left < a.right && a.top < t.bottom && t.top < a.bottom) clash.push(`${a.what} on an age tick`)
      for (let j = i + 1; j < boxes.length; j++) {
        const b = boxes[j]
        if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) clash.push(`${a.what} on ${b.what}`)
      }
    }
    return clash
  })
  expect(result, what).toEqual([])
}

async function noSidewaysScroll(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }))
  expect(scroll).toBeLessThanOrEqual(client)
}

test.describe('chart states on the design numbers', () => {
  for (const [label, size] of [['1440', DESK], ['375', PHONE]] as const) {
    test(`${label}: every state draws, labels apart, no sideways scroll`, async ({ page }) => {
      await page.setViewportSize(size)
      await page.goto('/dev/growth')
      await page.evaluate(() => document.fonts.ready)
      for (const key of STATES) {
        const state = page.getByTestId(`chart-${key}`)
        await state.scrollIntoViewIfNeeded()
        await expect(state.getByRole('img')).toBeVisible()
        await expectLabelsApart(state, `${key} at ${label}`)
        await shot(state, `chart-${key}-${label}`)
      }
      await noSidewaysScroll(page)
      if (label === '1440') {
        // The overlay never sits on a label or a dot.
        const history = page.getByTestId('chart-history')
        const clash = await history.evaluate((el) => {
          const over = el.querySelector('.gc-over')!.getBoundingClientRect()
          return [...el.querySelectorAll('.gc-label, [data-mark="dot"], [data-mark="end"], [data-mark="today"] text')]
            .map((n) => n.getBoundingClientRect())
            .filter((r) => r.left < over.right && over.left < r.right && r.top < over.bottom && over.top < r.bottom).length
        })
        expect(clash).toBe(0)
        // "Show as a table" moves focus to the log.
        await history.getByRole('link', { name: 'Show as a table' }).click()
        await expect(page.locator('#heights')).toBeFocused()
      }
    })
  }
})

test.describe('seed parent, real API (read only)', () => {
  test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')

  let saves = 0

  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signIn(context.request, 'PARENT').catch(() => signIn(context.request, 'PARENT'))
    expect((await command(context.request, 'athletes/getAthletes', {})).status()).toBe(200)
    saves = 0
    context.on('request', (request) => { if (request.url().includes('/athletes/saveAthleteValues')) saves++ })
  })

  test.afterEach(() => expect(saves).toBe(0))

  for (const [label, size] of [['1440', DESK], ['375', PHONE]] as const) {
    test(`${label}: Ava's chart (line, path to 18) and Mia's (one height, the measure-again message)`, async ({ page }) => {
      await page.setViewportSize(size)
      await page.goto('/dev/growth')
      const picker = page.getByRole('group', { name: 'Athlete' })

      await picker.getByRole('button', { name: 'Ava' }).click()
      const live = page.getByTestId('growth-live-chart')
      await expect(live.getByRole('img', { name: /^Ava’s height by age: .+ cm on .+, .+ cm on .+, .+ cm on .+\. Estimated height at 18: about \d+ cm\.$/ })).toBeVisible()
      await expect(live.locator('[data-mark="dot"]')).toHaveCount(3)
      await expect(live.locator('[data-mark="line"]')).toHaveCount(1)
      await expect(live.locator('[data-mark="path"]')).toHaveCount(1)
      await expect(live.locator('[data-mark="end"]')).toHaveCount(1)
      await page.evaluate(() => document.fonts.ready)
      await expectLabelsApart(live, `Ava at ${label}`)
      await noSidewaysScroll(page)
      await shot(live, `seed-ava-${label}`)

      await picker.getByRole('button', { name: 'Mia' }).click()
      await expect(live.getByRole('img', { name: /^Mia’s height by age: [^,]+ cm on [^,]+\. Estimated height at 18/ })).toBeVisible()
      await expect(live.locator('[data-mark="dot"]')).toHaveCount(1)
      await expect(live.locator('[data-mark="line"]')).toHaveCount(0)
      await expect(live.locator('[data-mark="path"]')).toHaveCount(0)
      await expect(live.locator('[data-mark="end"]')).toHaveCount(1)
      await expect(live.getByTestId('height-chart-message')).toHaveText(/^Measure again around \d+ \w{3} to see the line\. .+ how she is growing\.$/)
      await expectLabelsApart(live, `Mia at ${label}`)
      await noSidewaysScroll(page)
      await shot(live, `seed-mia-${label}`)
    })
  }
})
