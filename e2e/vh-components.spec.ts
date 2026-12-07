import { expect, type Page, test } from '@playwright/test'

// B3a: the Varsity Heritage foundation in a real browser, on the development-only demo route.
// Fonts come from the app's own bundle (never Google), keyboard focus is drawn, every control has a 44 x 44 px hit
// area, and nothing scrolls sideways on a 375 px phone.

const DEMO = '/dev/components'
const FAMILIES = ['Graduate', 'Barlow', 'Barlow Condensed', 'Courier Prime', 'Yellowtail']

function trackRequests(page: Page): string[] {
  const urls: string[] = []
  page.on('request', (r) => urls.push(r.url()))
  return urls
}

const isGoogle = (url: string) => /(^|\.)(google|googleapis|gstatic)\.com$/i.test(new URL(url).hostname)

test.describe('fonts', () => {
  test('load from the bundle, never from Google', async ({ page, baseURL }) => {
    const urls = trackRequests(page)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))

    await page.goto(DEMO)
    await expect(page.getByRole('heading', { name: 'Varsity Heritage components' })).toBeVisible()
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready
      return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family.replace(/"/g, '')} ${f.weight}`)
    })

    for (const family of FAMILIES) expect(loaded.some((f) => f.startsWith(`${family} `)), `${family} loaded`).toBe(true)
    // The weights the designs use, each actually fetched.
    for (const f of ['Barlow 400', 'Barlow 500', 'Barlow 600', 'Barlow 700', 'Barlow Condensed 500', 'Barlow Condensed 600',
      'Barlow Condensed 700', 'Courier Prime 400', 'Courier Prime 700', 'Graduate 400', 'Yellowtail 400'])
      expect(loaded, f).toContain(f)

    const fontFiles = urls.filter((u) => /\.(woff2?|ttf|otf)(\?|$)/.test(u))
    expect(fontFiles.length).toBeGreaterThan(0)
    for (const u of fontFiles) expect(new URL(u).origin, u).toBe(new URL(baseURL!).origin)
    expect(urls.filter(isGoogle)).toEqual([])
    expect(errors).toEqual([])
  })

  for (const path of ['/', '/evaluation', '/sign-in']) {
    test(`no request to Google on ${path}`, async ({ page }) => {
      const urls = trackRequests(page)
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      expect(urls.filter(isGoogle)).toEqual([])
    })
  }
})

test.describe('demo route', () => {
  test('keyboard focus is visible on every control', async ({ page }) => {
    await page.goto(DEMO)
    await expect(page.getByRole('heading', { name: 'Varsity Heritage components' })).toBeVisible()
    const count = await page.locator('main button:not([disabled]), main a[href], main [tabindex="0"], header button').count()
    expect(count).toBeGreaterThan(20)

    const seen: string[] = []
    for (let i = 0; i < count + 5; i++) {
      await page.keyboard.press('Tab')
      const focus = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null
        if (!el || el === document.body || !el.closest('.vh-root')) return null
        const s = getComputedStyle(el)
        return { name: el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.tagName, style: s.outlineStyle, width: parseFloat(s.outlineWidth) }
      })
      if (!focus) continue
      seen.push(focus.name)
      expect(focus.style, `outline on "${focus.name}"`).not.toBe('none')
      expect(focus.width, `outline width on "${focus.name}"`).toBeGreaterThanOrEqual(2)
    }
    expect(seen.length).toBeGreaterThanOrEqual(count - 1)
  })

  for (const width of [1440, 375]) {
    test(`every control has a 44 x 44 px hit area (${width} px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(DEMO)
      await expect(page.getByRole('heading', { name: 'Varsity Heritage components' })).toBeVisible()
      // Enabled controls (a disabled control takes no taps).
      const controls = page.locator('.vh-root :is(button, a[href], [role="switch"]):not([disabled]):not(.Mui-disabled)')
      const n = await controls.count()
      const small: string[] = []
      for (let i = 0; i < n; i++) {
        const el = controls.nth(i)
        const miss = await el.evaluate((node) => {
          node.scrollIntoView({ block: 'center', inline: 'center' })
          const r = node.getBoundingClientRect()
          const cx = r.left + r.width / 2
          const cy = r.top + r.height / 2
          // The control must take taps 44 px across in both directions around its centre: the edge points sit 21.5 px
          // out (0.5 px left for sub-pixel rounding), the diagonal ones on a 44 px circle, so a round or rounded
          // control passes and a 30 px avatar or a 36 px chip without an enlarged hit area fails.
          const e = 21.5
          const d = 15
          const pts = [[cx, cy - e], [cx, cy + e], [cx - e, cy], [cx + e, cy], [cx - d, cy - d], [cx + d, cy - d], [cx - d, cy + d], [cx + d, cy + d]]
          const bad = pts.map(([x, y]) => document.elementFromPoint(x, y)).filter((hit) => !hit || !(hit === node || node.contains(hit)))
          const name = node.getAttribute('aria-label') ?? (node.textContent?.trim() || node.getAttribute('aria-labelledby'))
          return bad.length ? `${name} (${Math.round(r.width)}x${Math.round(r.height)}) hit ${bad.map((b) => b?.className).join(' | ')}` : null
        })
        if (miss) small.push(miss)
      }
      expect(small).toEqual([])
    })
  }

  test('the bottom sheet opens as a dialog, traps focus and closes with Escape', async ({ page }) => {
    await page.goto(DEMO)
    const open = page.getByRole('button', { name: 'Open bottom sheet' })
    await open.click()
    const sheet = page.getByRole('dialog', { name: 'Switch athlete' })
    await expect(sheet).toBeVisible()
    await expect.poll(() => sheet.evaluate((d) => d.contains(document.activeElement))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
    await expect(open).toBeFocused()
  })
})

test.describe('375 px phone', () => {
  test.use({ viewport: { width: 375, height: 812 } })

  for (const path of [DEMO, '/', '/evaluation', '/sign-in', '/sign-up']) {
    test(`${path} does not scroll sideways`, async ({ page }) => {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      const [scroll, client] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
      expect(scroll).toBeLessThanOrEqual(client)
    })
  }
})
