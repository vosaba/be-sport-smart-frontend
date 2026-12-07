import { expect, type Locator, type Page, test } from '@playwright/test'

import { sidewaysScroll } from './support/mockAccount'

// G6-C3, the guest card in a real browser against the local API: a signed-out visitor, a fresh browser each test (no
// cookie, no stored card). Only the made-up child "Mia" is typed; the card stays in the browser's localStorage.
// GUEST_SHOTS=<folder> also saves the screenshots for the design check.

const DESK = { width: 1440, height: 900 }
const PHONE = { width: 375, height: 812 }

async function shot(page: Page, name: string, fullPage = false) {
  const dir = process.env.GUEST_SHOTS
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage })
}

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Who are you measuring?' })

async function expectHit(locator: Locator, what: string) {
  const box = await locator.boundingBox()
  expect(box, what).not.toBeNull()
  expect(box!.width, `${what} width`).toBeGreaterThanOrEqual(44)
  expect(box!.height, `${what} height`).toBeGreaterThanOrEqual(44)
}

/** The hit area of a control drawn smaller, enlarged by a ::after layer (inline links). */
async function expectHitArea(locator: Locator, what: string) {
  const size = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const after = getComputedStyle(el, '::after')
    const h = after.content !== 'none' && after.height !== 'auto' ? parseFloat(after.height) : 0
    return { height: Math.max(r.height, h) }
  })
  expect(size.height, `${what} height`).toBeGreaterThanOrEqual(44)
}

async function startCard(page: Page) {
  const s = sheet(page)
  await s.getByRole('textbox', { name: 'First name or nickname' }).fill('Mia')
  await s.getByRole('combobox', { name: 'Birth month' }).selectOption({ label: 'March' })
  const year = new Date().getFullYear() - 11
  await s.getByRole('combobox', { name: 'Birth year' }).selectOption(String(year))
  await s.getByRole('button', { name: 'Girl' }).click()
  await s.getByRole('button', { name: 'Start the card' }).click()
  await expect(s).toBeHidden()
}

test.describe('desktop, 1440', () => {
  test.use({ viewport: DESK })

  test('first visit: the welcome sheet, then the card with Event S from the card; the card survives a reload', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/scorecard')
    await expect(sheet(page)).toBeVisible()
    await expect(sheet(page).getByRole('textbox', { name: 'First name or nickname' })).toBeFocused()
    await expect(sheet(page).getByRole('button', { name: 'Start the card' })).toBeDisabled()
    await shot(page, 'desk-1440-welcome')
    await startCard(page)
    await expect(page.getByRole('heading', { level: 1, name: 'Mia’s tryout scorecard' })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Sign-in · From Mia’s card' })).toBeVisible()
    await expect(page.getByRole('banner').first().getByText('Mia, 11')).toBeVisible()
    await shot(page, 'desk-1440-card')

    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('bss.guestCard.v1') as string).state)
    expect(stored).toMatchObject({ name: 'Mia', birthMonth: 3, gender: 'Female', welcomeSeen: true })

    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Mia’s tryout scorecard' })).toBeVisible()
    await expect(sheet(page)).toBeHidden()
    expect(errors).toEqual([])
  })

  test('stamp a height: the projected height shows, Kept on this device counts it, Clear card and Undo work', async ({ page }) => {
    await page.goto('/scorecard')
    await startCard(page)
    await page.getByRole('button', { name: /^Height/ }).first().click()
    const slip = page.getByRole('group', { name: /^Entry slip: Mia, Height/ })
    await slip.getByRole('textbox', { name: 'Value in cm' }).fill('148')
    await slip.getByRole('button', { name: 'Stamp it' }).click()
    await expect(slip).toBeHidden()
    await expect(page.getByText('Kept on this device')).toBeVisible()
    await expect(page.getByText(/1 box\b/)).toBeVisible()
    await shot(page, 'desk-1440-card-height')

    await page.getByRole('button', { name: 'Clear card' }).click()
    await expect(page.getByText('Card cleared')).toBeVisible()
    await expect(page.getByText('Kept on this device')).toBeVisible()
    await shot(page, 'desk-1440-cleared')
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Mia’s tryout scorecard' })).toBeVisible()
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('bss.guestCard.v1') as string).state.values.height.value)
    expect(stored).toBe('148')
  })

  test('Standings and Growth work from the card: ranked sports; one real number and three samples', async ({ page }) => {
    await page.goto('/scorecard')
    await startCard(page)
    await page.getByRole('button', { name: /^Height/ }).first().click()
    const slip = page.getByRole('group', { name: /^Entry slip: Mia, Height/ })
    await slip.getByRole('textbox', { name: 'Value in cm' }).fill('148')
    await slip.getByRole('button', { name: 'Stamp it' }).click()
    await expect(slip).toBeHidden()

    await page.getByRole('navigation', { name: 'Product' }).getByRole('link', { name: 'Standings' }).click()
    await expect(page).toHaveURL(/\/standings$/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await shot(page, 'desk-1440-standings')

    await page.getByRole('navigation', { name: 'Product' }).getByRole('link', { name: 'Growth' }).click()
    await expect(page.getByTestId('growth-height-at-18')).toContainText('about')
    await expect(page.getByTestId('growth-height-at-18').getByText('Estimate')).toBeVisible()
    for (const id of ['growth-bmi-today', 'growth-bmi-at-18', 'growth-velocity']) {
      await expect(page.getByTestId(id).getByText('Sample')).toBeVisible()
    }
    await expect(page.getByTestId('growth-guest-keep')).toBeVisible()
    await shot(page, 'desk-1440-growth')
    await page.getByTestId('growth-guest-keep').getByRole('button', { name: 'Create free account' }).click()
    // G6-C4: the account prompt says why before it goes on.
    await page.getByRole('dialog', { name: 'Create a free account to see every growth number.' }).getByRole('button', { name: 'Create free account' }).click()
    await expect(page).toHaveURL(/\/sign-up\?next=%2Fgrowth&intent=growth$/)
  })

  test('Skip: no profile, Event S waits; "Who are you measuring?" opens the sheet again; Sign in comes back here', async ({ page }) => {
    await page.goto('/scorecard')
    await sheet(page).getByRole('button', { name: 'Skip' }).click()
    await expect(sheet(page)).toBeHidden()
    await expect(page.getByRole('button', { name: 'Who are you measuring?' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Sign in' }).first()).toHaveAttribute('href', '/sign-in?next=%2Fscorecard')
    await page.goto('/family')
    await expect(page).toHaveURL(/\/sign-in\?next=%2Ffamily$/)
  })
})

test.describe('phone, 375', () => {
  test.use({ viewport: PHONE })

  test('the bottom sheet, the card, the tab bar with Sign in: no sideways scroll, 44 px targets, keyboard', async ({ page }) => {
    await page.goto('/scorecard')
    await expect(sheet(page)).toBeVisible()
    expect(await sidewaysScroll(page)).toBe(0)
    await shot(page, 'phone-375-welcome')
    for (const name of ['Start the card', 'Skip', 'Girl', 'Boy']) await expectHit(sheet(page).getByRole('button', { name }), name)
    for (const name of ['Birth month', 'Birth year']) await expectHit(sheet(page).getByRole('combobox', { name }), name)
    // Keyboard: Tab leads through the fields in order.
    await sheet(page).getByRole('textbox', { name: 'First name or nickname' }).focus()
    await page.keyboard.type('Mia')
    await page.keyboard.press('Tab')
    await expect(sheet(page).getByRole('combobox', { name: 'Birth month' })).toBeFocused()
    await startCard(page)

    expect(await sidewaysScroll(page)).toBe(0)
    await expect(page.getByRole('banner').first().getByText('Mia’s card')).toBeVisible()
    await expect(page.getByRole('banner').first().getByText('Guest')).toBeVisible()
    const tabs = page.getByRole('navigation', { name: 'Product' })
    await expect(tabs.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in?next=%2Fscorecard')
    await expectHit(tabs.getByRole('link', { name: 'Sign in' }), 'Sign in tab')
    await expectHitArea(page.getByRole('button', { name: 'Clear card' }), 'Clear card')
    await expectHitArea(page.getByRole('button', { name: 'Edit', exact: true }), 'Edit')
    await shot(page, 'phone-375-card', true)

    for (const path of ['/standings', '/growth']) {
      await page.goto(path)
      await expect(page.getByRole('banner').first()).toBeVisible()
      expect(await sidewaysScroll(page), path).toBe(0)
    }
    await shot(page, 'phone-375-growth', true)
  })
})
