import { expect, type Locator, type Page, test } from '@playwright/test'

import { EMAIL, extraAthletes, type MockAccount, mockAccount, parker, sidewaysScroll } from './support/mockAccount'

// G1-C3, app shell B, in a real browser. Signed-in states use mocked account and athlete commands (Parker
// fixtures, support/mockAccount.ts); the seed-based runs (sign in as the seed parent and staff account) wait for B2.
// SHELL_SHOTS=<folder> also saves the screenshots for the design check.

const { leo, mia, ava } = parker
const three: MockAccount = { kind: 'parent', athletes: [leo, mia, ava], selected: 'mia-id' }
const DESK = { width: 1440, height: 900 }
const PHONE = { width: 375, height: 812 }

async function open(page: Page, account: MockAccount, path: string, size = DESK) {
  await page.setViewportSize(size)
  await mockAccount(page, account)
  await page.goto(path)
}

async function shot(page: Page, name: string, fullPage = false) {
  const dir = process.env.SHELL_SHOTS
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage })
}

const tabRow = (page: Page) => page.getByRole('navigation', { name: 'Athletes and family' })

async function expectHit(locator: Locator, what: string) {
  const box = await locator.boundingBox()
  expect(box, what).not.toBeNull()
  expect(box!.width, `${what} width`).toBeGreaterThanOrEqual(44)
  expect(box!.height, `${what} height`).toBeGreaterThanOrEqual(44)
}

test.describe('desktop, 1440', () => {
  test('three athletes, Mia selected: tabs in colour, Mia raised, Family last, logo to her scorecard', async ({ page }) => {
    await open(page, three, '/scorecard')
    const row = tabRow(page)
    await expect(row.getByRole('link', { name: 'Mia, 11' })).toHaveAttribute('aria-current', 'true')
    expect(await row.getByRole('link').evaluateAll((links) => links.map((l) => l.getAttribute('aria-label') ?? l.textContent)))
      .toEqual(['Leo, 14', 'Mia, 11', 'Ava, 9', 'Family'])
    const colours = await row.locator('.vh-atab:not(.vh-atab--fam)').evaluateAll((tabs) =>
      tabs.map((t) => getComputedStyle(t.querySelector('.vh-av')!).backgroundColor))
    expect(colours).toEqual(['rgb(47, 92, 168)', 'rgb(184, 50, 42)', 'rgb(44, 110, 73)'])
    await expect(row.getByRole('link', { name: 'Mia, 11' })).toHaveCSS('background-color', 'rgb(184, 50, 42)')
    const logo = page.getByRole('link', { name: 'Be Sport Smart' })
    await expect(logo).toHaveAttribute('href', '/scorecard')
    await expect(logo).toHaveAttribute('title', 'To Mia’s scorecard')
    await expect(page.getByRole('navigation', { name: 'Product' }).getByRole('link', { name: 'Scorecard' })).toHaveAttribute('aria-current', 'page')
    await shot(page, 'desk-1440-three-athletes-mia')
  })

  test('Mia raised on Standings and Growth; Family raised on /family and /combine-day', async ({ page }) => {
    await open(page, three, '/standings')
    await expect(tabRow(page).getByRole('link', { name: 'Mia, 11' })).toHaveAttribute('aria-current', 'true')
    await page.goto('/growth')
    await expect(tabRow(page).getByRole('link', { name: 'Mia, 11' })).toHaveAttribute('aria-current', 'true')
    for (const path of ['/family', '/combine-day']) {
      await page.goto(path)
      await expect(tabRow(page).getByRole('link', { name: 'Family' })).toHaveAttribute('aria-current', 'true')
      await expect(tabRow(page).locator('[aria-current]')).toHaveCount(1)
    }
    await shot(page, 'desk-1440-family-wide')
  })

  test('a tab switches Mia → Leo on the same page, without a toast', async ({ page }) => {
    await open(page, three, '/standings/volleyball')
    await tabRow(page).getByRole('link', { name: 'Leo, 14' }).click()
    await expect(tabRow(page).getByRole('link', { name: 'Leo, 14' })).toHaveAttribute('aria-current', 'true')
    await expect(page).toHaveURL(/\/standings\/volleyball$/)
    await expect(page.getByText('Now showing Leo')).toHaveCount(0)
  })

  test('the tab row is reachable and operable from the keyboard, with a visible focus ring', async ({ page }) => {
    await open(page, three, '/scorecard')
    const leoTab = tabRow(page).getByRole('link', { name: 'Leo, 14' })
    await expect(leoTab).toBeVisible()
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Tab')
      if (await leoTab.evaluate((el) => el === document.activeElement)) break
    }
    await expect(leoTab).toBeFocused()
    const outline = await leoTab.evaluate((el) => { const s = getComputedStyle(el); return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) } })
    expect(outline.style).toBe('solid')
    expect(outline.width).toBeGreaterThanOrEqual(2)
    await shot(page, 'desk-1440-keyboard-focus')
    await page.keyboard.press('Enter')
    await expect(leoTab).toHaveAttribute('aria-current', 'true')
    await page.keyboard.press('Tab')
    await expect(tabRow(page).getByRole('link', { name: 'Mia, 11' })).toBeFocused()
  })

  test('a link switch shows "Now showing Leo", which closes with ✕', async ({ page }) => {
    await open(page, three, '/scorecard?a=leo-id')
    const toast = page.getByRole('status').filter({ hasText: 'Now showing Leo' })
    await expect(toast).toBeVisible()
    await expect(page).toHaveURL(/\/scorecard$/)
    await expect(tabRow(page).getByRole('link', { name: 'Leo, 14' })).toHaveAttribute('aria-current', 'true')
    await shot(page, 'desk-1440-now-showing-leo')
    await toast.getByRole('button', { name: 'Close' }).click()
    await expect(toast).toHaveCount(0)
  })

  test('two athletes: the same row with two tabs', async ({ page }) => {
    await open(page, { kind: 'parent', athletes: [leo, mia], selected: 'mia-id' }, '/scorecard')
    await expect(tabRow(page).getByRole('link')).toHaveCount(3)
    await shot(page, 'desk-1440-two-athletes')
  })

  test('one athlete: no tab row, "Profile" at the end of the bar', async ({ page }) => {
    await open(page, { kind: 'parent', athletes: [mia] }, '/scorecard')
    await expect(page.getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/family')
    await expect(tabRow(page)).toHaveCount(0)
    await shot(page, 'desk-1440-one-athlete')
  })

  test('no athlete: the minimal bar with the email and Sign out', async ({ page }) => {
    await open(page, { kind: 'parent', athletes: [] }, '/scorecard')
    await expect(page).toHaveURL(/\/family$/)
    await expect(page.getByRole('banner').getByText(EMAIL)).toBeVisible()
    await expect(page.getByRole('banner').getByRole('button', { name: 'Sign out' })).toBeVisible()
    await expect(page.getByRole('navigation')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Be Sport Smart' })).toHaveAttribute('title', 'To Family')
    await shot(page, 'desk-1440-no-athlete')
  })

  test('guest: Sign in and Create free account', async ({ page }) => {
    await open(page, { kind: 'guest' }, '/scorecard')
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Create free account' })).toBeVisible()
    // G6-C3: a guest has the product tabs (no athlete tabs, no bell) and Sign in comes back to this page.
    await expect(page.getByRole('navigation', { name: 'Product' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Athletes and family' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in?next=%2Fscorecard')
    await shot(page, 'desk-1440-guest')
  })

  test('Admin-only account: staff bar on /sport-score-data; parent pages go there; no athlete calls', async ({ page }) => {
    const athleteCalls: string[] = []
    page.on('request', (r) => { if (r.url().includes('/api/v1/athletes/')) athleteCalls.push(r.url()) })
    await open(page, { kind: 'staff' }, '/scorecard')
    await expect(page).toHaveURL(/\/sport-score-data$/)
    await expect(page.getByRole('navigation', { name: 'Product' }).getByRole('link', { name: 'Sport score data' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByText(EMAIL)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
    await expect(tabRow(page)).toHaveCount(0)
    await shot(page, 'desk-1440-staff')
    expect(athleteCalls).toEqual([])
  })

  test('a parent who is also Admin gets the Admin menu', async ({ page }) => {
    await open(page, { ...three, admin: true } as MockAccount, '/scorecard')
    await page.getByRole('button', { name: 'Admin' }).click()
    await expect(page.getByRole('menuitem', { name: 'Sport score data' })).toBeVisible()
    await page.waitForTimeout(400)
    await shot(page, 'desk-1440-admin-menu')
    await page.getByRole('menuitem', { name: 'Sport score data' }).click()
    await expect(page).toHaveURL(/\/sport-score-data$/)
  })

  test('athletes loading: skeleton tabs, no redirect', async ({ page }) => {
    await open(page, { kind: 'parent', athletes: [], holdAthletes: true }, '/standings')
    await expect(tabRow(page)).toHaveAttribute('aria-busy', 'true')
    await expect(page).toHaveURL(/\/standings$/)
    await shot(page, 'desk-1440-athletes-loading')
  })

  test('athletes failed to load: "Try again", no redirect', async ({ page }) => {
    await open(page, { kind: 'parent', athletes: [], failAthletes: true }, '/scorecard')
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
    await expect(page).toHaveURL(/\/scorecard$/)
    await shot(page, 'desk-1440-athletes-failed')
  })

  test('seven athletes: the pill and the switch menu', async ({ page }) => {
    await open(page, { kind: 'parent', athletes: [leo, mia, ava, ...extraAthletes(4)], selected: 'mia-id' }, '/scorecard')
    await page.getByRole('button', { name: 'Athlete: Mia, 11. Switch athlete' }).click()
    const menu = page.getByRole('menu', { name: 'Switch athlete' })
    await expect(menu.getByRole('menuitemradio')).toHaveCount(7)
    await expect(menu.getByRole('menuitemradio', { name: /Mia, 11/ })).toHaveAttribute('aria-checked', 'true')
    await page.waitForTimeout(400) // the menu's opening transition, for the screenshot
    await shot(page, 'desk-1440-seven-athletes-menu')
    await menu.getByRole('menuitemradio', { name: /Ava, 9/ }).click()
    await expect(page.getByText('Now showing Ava')).toBeVisible()
  })

  test('the bell with a badge (dev preview, wired to the notifications panel)', async ({ page }) => {
    await open(page, three, '/dev/shell')
    const bell = page.getByRole('button', { name: /^Notifications/ })
    await expect(bell).toBeVisible()
    await expectHit(bell, 'bell')
    await shot(page, 'desk-1440-bell-badge')
  })

  test('the bell is in the app for parents (G1-C7), not for guests', async ({ page }) => {
    await open(page, three, '/scorecard')
    await expect(tabRow(page)).toBeVisible()
    await expect(page.getByRole('button', { name: /^Notifications/ })).toHaveCount(1)
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await open(page, { kind: 'guest' }, '/scorecard')
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Notifications/ })).toHaveCount(0)
  })
})

test.describe('phone, 375', () => {
  test('three athletes: crest, "Mia, 11", two avatars; five bottom tabs; hit areas', async ({ page }) => {
    await open(page, three, '/scorecard', PHONE)
    const bar = page.getByRole('banner')
    await expect(bar.getByText('Mia, 11')).toBeVisible()
    await expectHit(bar.getByRole('button', { name: 'Switch to Leo' }), 'avatar Leo')
    await expectHit(bar.getByRole('button', { name: 'Switch to Ava' }), 'avatar Ava')
    await expectHit(page.getByRole('link', { name: 'Be Sport Smart' }), 'crest')
    const tabs = page.getByRole('navigation', { name: 'Product' }).getByRole('link')
    await expect(tabs).toHaveText(['Scorecard', 'Standings', 'Growth', 'Combine', 'Family'])
    for (const tab of await tabs.all()) await expectHit(tab, `bottom tab ${await tab.textContent()}`)
    expect(await sidewaysScroll(page)).toBe(0)
    await shot(page, 'phone-375-three-athletes-mia')
  })

  test('tapping Leo switches, toasts, and keeps the page', async ({ page }) => {
    await open(page, three, '/standings', PHONE)
    await page.getByRole('button', { name: 'Switch to Leo' }).click()
    await expect(page.getByRole('banner').getByText('Leo, 14')).toBeVisible()
    const toast = page.getByRole('status').filter({ hasText: 'Now showing Leo' })
    await expect(toast).toBeVisible()
    await expectHit(toast.getByRole('button', { name: 'Close' }), 'toast close')
    await expect(page).toHaveURL(/\/standings$/)
    await shot(page, 'phone-375-now-showing-leo')
  })

  test('family-wide page: every athlete an avatar; Family tab on', async ({ page }) => {
    await open(page, three, '/family', PHONE)
    await expect(page.getByRole('button', { name: /^Switch to / })).toHaveCount(3)
    await expect(page.getByRole('navigation', { name: 'Product' }).getByRole('link', { name: 'Family' })).toHaveAttribute('aria-current', 'page')
    await shot(page, 'phone-375-family-wide')
  })

  test('two athletes: one name, one avatar', async ({ page }) => {
    await open(page, { kind: 'parent', athletes: [leo, mia], selected: 'mia-id' }, '/scorecard', PHONE)
    await expect(page.getByRole('banner').getByText('Mia, 11')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Switch to / })).toHaveCount(1)
    await shot(page, 'phone-375-two-athletes')
  })

  test('one athlete: name chip, fifth tab "Profile"', async ({ page }) => {
    await open(page, { kind: 'parent', athletes: [mia] }, '/scorecard', PHONE)
    await expect(page.getByRole('navigation', { name: 'Product' }).getByRole('link').last()).toHaveText('Profile')
    await expect(page.getByRole('button', { name: /^Switch to / })).toHaveCount(0)
    expect(await sidewaysScroll(page)).toBe(0)
    await shot(page, 'phone-375-one-athlete')
  })

  test('five athletes: the pill and "Who are we looking at?"', async ({ page }) => {
    await open(page, { kind: 'parent', athletes: [leo, mia, ava, ...extraAthletes(2)], selected: 'mia-id' }, '/scorecard', PHONE)
    const pill = page.getByRole('button', { name: 'Athlete: Mia, 11. Switch athlete' })
    await expectHit(pill, 'pill')
    await pill.click()
    const sheet = page.getByRole('dialog', { name: 'Who are we looking at?' })
    await expect(sheet.getByRole('button', { name: /Mia, 11/ })).toHaveAttribute('aria-pressed', 'true')
    for (const row of await sheet.getByRole('button', { pressed: false }).all()) await expectHit(row, 'sheet row')
    await page.waitForTimeout(400)
    await shot(page, 'phone-375-five-athletes-sheet')
    await sheet.getByRole('button', { name: /Leo, 14/ }).click()
    await expect(page.getByText('Now showing Leo')).toBeVisible()
  })

  test('no athlete, guest, staff: no bottom tabs (a guest has them, with Sign in), nothing sideways', async ({ page }) => {
    for (const [account, path, name] of [
      [{ kind: 'parent', athletes: [] }, '/family', 'phone-375-no-athlete'],
      [{ kind: 'guest' }, '/scorecard', 'phone-375-guest'],
      [{ kind: 'staff' }, '/sport-score-data', 'phone-375-staff'],
    ] as [MockAccount, string, string][]) {
      await page.unrouteAll({ behavior: 'ignoreErrors' })
      await open(page, account, path, PHONE)
      await expect(page.getByRole('banner')).toBeVisible()
      await page.waitForLoadState('networkidle')
      await expect(page.locator('.shell-tabbar')).toHaveCount(account.kind === 'guest' ? 1 : 0)
      expect(await sidewaysScroll(page), name).toBe(0)
      await shot(page, name)
    }
  })

  test('the bell keeps its 44 px hit area (dev preview)', async ({ page }) => {
    await open(page, three, '/dev/shell', PHONE)
    await expectHit(page.getByRole('button', { name: /^Notifications/ }), 'bell')
    await shot(page, 'phone-375-bell-badge')
  })
})

test('nothing scrolls sideways at 375, 768 and 1280 in any variant', async ({ page }) => {
  const cases: [MockAccount, string][] = [
    [three, '/scorecard'], [three, '/family'], [{ kind: 'parent', athletes: [mia], admin: true }, '/scorecard'],
    [{ kind: 'parent', athletes: [leo, mia, ava, ...extraAthletes(3)], admin: true }, '/standings'],
    [{ kind: 'parent', athletes: [], admin: true }, '/family'], [{ kind: 'guest' }, '/scorecard'], [{ kind: 'staff' }, '/sport-score-data'],
  ]
  const wide: string[] = []
  for (const width of [375, 768, 1280]) {
    for (const [account, path] of cases) {
      await page.unrouteAll({ behavior: 'ignoreErrors' })
      await open(page, account, path, { width, height: 800 })
      await expect(page.getByRole('banner')).toBeVisible()
      await page.waitForLoadState('networkidle')
      const overflow = await sidewaysScroll(page)
      if (overflow > 0) wide.push(`${width} ${account.kind} ${path} +${overflow}px`)
      const bar = await page.getByRole('banner').evaluate((el) => el.scrollWidth - el.clientWidth)
      if (bar > 0) wide.push(`${width} ${account.kind} ${path}: bar +${bar}px`)
    }
  }
  expect(wide).toEqual([])
})
