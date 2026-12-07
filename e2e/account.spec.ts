import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'

import { type APIRequestContext, type Browser, type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test'

// useLocalApi is not a React hook; the alias keeps the hooks lint rule out of these helpers.
import { API, command, hasSeed, type SeedAccount, signIn, useLocalApi as routeApiToLocalhost } from './seed'
import { sidewaysScroll } from './support/mockAccount'

// G4-C7, the account section on Family, in a real browser against the local API.
// - Dana (the seed parent) is only READ: her name and email on the cards, the phone rows and sheets.
// - The second seed parent (no athlete) only opens the delete dialog and cancels.
// - Everything that changes an account (name, password, download, delete, sign out) runs on a THROWAWAY account made
//   here through the sign-up API (g4c7-<random>@bss-seed.test, a generated password that is never printed), and the
//   last test deletes it through the page: that is the delete test.
// ACCOUNT_SHOTS=<folder> saves the screenshots for the design check.

const DESK = { width: 1440, height: 900 }
const PHONE = { width: 375, height: 812 }

test.describe.configure({ mode: 'serial' })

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
  const dir = process.env.ACCOUNT_SHOTS
  if (!dir) return
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity),
    undefined, { timeout: 3000 }).catch(() => undefined)
  await page.waitForTimeout(250)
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

async function seedContext(browser: Browser, account: SeedAccount, viewport = DESK): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ viewport })
  await signInRetry(context.request, account)
  await routeApiToLocalhost(context)
  return { context, page: await context.newPage() }
}

const seedEmail = (account: SeedAccount): string => {
  const path = process.env.BSS_SEED_CREDENTIALS ?? `${process.env.HOME}/projects/run/be-sport-smart/.seed-credentials`
  const line = readFileSync(path, 'utf8').split('\n').find((l) => l.startsWith(`SEED_${account}_EMAIL=`))
  return line ? line.slice(line.indexOf('=') + 1).trim() : ''
}

const card = (page: Page, name: string) => page.getByRole('region', { name, exact: true })

test.describe('seed accounts (read only)', () => {
  test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')

  test('Family: "Dana Parker" and her email, four cards with Notifications second (G5-C4); 1440', async ({ browser }) => {
    const { context, page } = await seedContext(browser, 'PARENT')
    await page.goto('/family')
    const profile = card(page, 'Profile')
    await expect(profile.getByText('Dana Parker')).toBeVisible({ timeout: 15000 })
    await expect(profile.getByText(seedEmail('PARENT'))).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Account' })).toBeVisible()
    await expect(page.locator('.acc-grid > .acc-card')).toHaveCount(4)
    await expect(page.locator('.acc-grid > .acc-card h3')).toHaveText(['Profile', 'Notifications', 'Privacy & data', 'Sign out'])
    await expect(card(page, 'Notifications').getByRole('switch')).toHaveCount(4)
    await expect(card(page, 'Sign out')).toContainText(`Signed in as ${seedEmail('PARENT')} on this device.`)
    // The bar has no avatar menu any more.
    await expect(page.getByRole('banner').getByRole('button', { name: 'Account' })).toHaveCount(0)
    await page.getByRole('heading', { level: 2, name: 'Account' }).scrollIntoViewIfNeeded()
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await shot(page, 'desk-family-account')
    await context.close()
  })

  test('phone: the rows open their sheets; nothing scrolls sideways; 44 px hit areas', async ({ browser }) => {
    const { context, page } = await seedContext(browser, 'PARENT', PHONE)
    await page.goto('/family')
    const profileRow = page.getByRole('button', { name: new RegExp(`^Profile Dana Parker · ${seedEmail('PARENT').replace(/[.]/g, '\\.')}`) })
    await expect(profileRow).toBeVisible({ timeout: 15000 })
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await shot(page, 'phone-family-account')
    expect(await sidewaysScroll(page)).toBe(0)
    for (const name of [/^Profile/, /^Notifications/, /^Privacy & data/, /^Sign out$/]) await expectHitArea(page.locator('.acc-rows').getByRole('button', { name }), `row ${name}`)
    await expect(page.locator('.acc-rowbtn')).toHaveCount(4)

    await profileRow.click()
    const sheet = page.getByRole('dialog', { name: 'Profile' })
    await expect(sheet.getByText('Dana Parker')).toBeVisible()
    for (const name of ['Edit profile', 'Change password', 'Close']) await expectHitArea(sheet.getByRole('button', { name }), name)
    expect(await sidewaysScroll(page)).toBe(0)
    await shot(page, 'phone-sheet-profile')
    await sheet.getByRole('button', { name: 'Close' }).click()
    await expect(sheet).toHaveCount(0)
    await expect(profileRow).toBeFocused()

    await page.locator('.acc-rows').getByRole('button', { name: /^Privacy & data/ }).click()
    const privacy = page.getByRole('dialog', { name: 'Privacy & data' })
    for (const name of ['Download my data', 'Delete account and all cards']) await expectHitArea(privacy.getByRole('button', { name }), name)
    for (const name of ['Privacy notice', 'Terms']) await expectHitArea(privacy.getByRole('link', { name }), name)
    await shot(page, 'phone-sheet-privacy')
    await page.keyboard.press('Escape')
    await expect(privacy).toHaveCount(0)
    await context.close()
  })

  test('the second seed account (no athlete) reaches "Delete account" from the first-athlete page, then cancels', async ({ browser }) => {
    const { context, page } = await seedContext(browser, 'NEW_PARENT')
    await page.goto('/family')
    // Another agent may give this account athletes for a while: only then is there no first-athlete page.
    const first = page.getByRole('heading', { level: 1, name: 'Name your first athlete' })
    await expect(first.or(page.getByRole('heading', { level: 1, name: /My athletes|profile/ }))).toBeVisible({ timeout: 15000 })
    test.skip(!(await first.isVisible()), 'the second seed parent has athletes right now (another agent)')
    await expect(page.locator('.acc-grid > .acc-card')).toHaveCount(4)
    const remove = card(page, 'Privacy & data').getByRole('button', { name: 'Delete account and all cards' })
    await expect(remove).toBeEnabled()
    await remove.click()
    const dialog = page.getByRole('dialog', { name: 'Delete your account?' })
    await expect(dialog).toContainText('This deletes your account. It can’t be undone.')
    await shot(page, 'desk-none-delete-dialog')
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(remove).toBeFocused()
    await context.close()
  })
})

test.describe('a throwaway account: name, password, download, sign out, delete', () => {
  const email = `g4c7-${randomBytes(5).toString('hex')}@bss-seed.test`
  // Meets Identity's default rules (upper, lower, digit, symbol, 6+). Never printed.
  let password = `Tw!${randomBytes(9).toString('base64url')}a1`
  const newPassword = `Nw#${randomBytes(9).toString('base64url')}b2`
  let created = false
  let deleted = false

  async function signInThrowaway(request: APIRequestContext, pass = password) {
    return request.post(`${API}/api/v1/identity/signIn`, { data: { email, password: pass } })
  }

  async function throwawayContext(browser: Browser, viewport = DESK): Promise<{ context: BrowserContext; page: Page }> {
    const context = await browser.newContext({ viewport, acceptDownloads: true })
    const response = await signInThrowaway(context.request)
    expect(response.ok(), 'throwaway sign-in').toBe(true)
    await routeApiToLocalhost(context)
    return { context, page: await context.newPage() }
  }

  test.beforeAll(async ({ playwright }) => {
    const request = await playwright.request.newContext()
    const response = await request.post(`${API}/api/v1/identity/signUp`, { data: { email, password } })
    expect(response.ok(), `sign-up answered ${response.status()}`).toBe(true)
    created = true
    await request.dispose()
  })

  // If a test failed before the delete test ran, remove the account anyway (never leave it behind).
  test.afterAll(async ({ playwright }) => {
    if (!created || deleted) return
    const request = await playwright.request.newContext()
    for (const pass of [password, newPassword]) {
      if ((await signInThrowaway(request, pass)).ok()) {
        await command(request, 'identity/deleteAccount', { password: pass })
        break
      }
    }
    await request.dispose()
  })

  test('no athlete yet: the account under "Name your first athlete"', async ({ browser }) => {
    const { context, page } = await throwawayContext(browser)
    await page.goto('/family')
    await expect(page.getByRole('heading', { level: 1, name: 'Name your first athlete' })).toBeVisible({ timeout: 15000 })
    // No name yet: the email is the big line.
    await expect(card(page, 'Profile').locator('.acc-big')).toHaveText(email)
    await expect(page.locator('.acc-grid > .acc-card')).toHaveCount(4)
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await shot(page, 'desk-none')
    await page.setViewportSize(PHONE)
    await expect(page.locator('.acc-rows')).toBeVisible()
    expect(await sidewaysScroll(page)).toBe(0)
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await shot(page, 'phone-none')
    await context.close()
  })

  /** Phone: opens a row's sheet, then an action in it (the dialog opens over the sheet). */
  async function openFromPhone(page: Page, row: RegExp, sheet: string, action: string) {
    await page.locator('.acc-rows').getByRole('button', { name: row }).click()
    await page.getByRole('dialog', { name: sheet }).getByRole('button', { name: action }).click()
  }

  /** Back from phone to desktop width (the page swaps its layout: open dialogs close). */
  async function toDesk(page: Page) {
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await page.setViewportSize(DESK)
  }

  test('one athlete (Profile): edit the name', async ({ browser }) => {
    const { context, page } = await throwawayContext(browser)
    const made = await command(context.request, 'athletes/createAthlete', {
      name: 'Testy', birthYear: 2016, birthMonth: 4, gender: 'Female', colour: 'teal', plays: [], consentVersion: 'placeholder',
    })
    expect(made.ok(), 'createAthlete').toBe(true)
    await page.goto('/family')
    await expect(page.getByRole('heading', { level: 1, name: 'Testy’s profile' })).toBeVisible({ timeout: 15000 })
    const side = page.locator('.fam-pgrid__side')
    await expect(side.locator('.acc-card')).toHaveCount(4)
    await shot(page, 'desk-profile')

    const edit = card(page, 'Profile').getByRole('button', { name: 'Edit profile' })
    await edit.click()
    const dialog = page.getByRole('dialog', { name: 'Edit profile' })
    const field = dialog.getByLabel('Your name')
    await expect(field).toBeFocused()
    await expect(field).toHaveAttribute('autocomplete', 'name')
    await field.fill('  Test Parent  ')
    await shot(page, 'desk-edit-profile')
    // Tab stays inside the dialog.
    for (let i = 0; i < 5; i++) await page.keyboard.press('Tab')
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true)
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(card(page, 'Profile').locator('.acc-big')).toHaveText('Test Parent')
    await expect(edit).toBeFocused()
    const account = await (await command(context.request, 'identity/getAccount', {})).json() as { displayName: string }
    expect(account.displayName).toBe('Test Parent')

    await page.setViewportSize(PHONE)
    await expect(page.getByRole('button', { name: `Profile Test Parent · ${email}` })).toBeVisible()
    expect(await sidewaysScroll(page)).toBe(0)
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await shot(page, 'phone-profile')
    await openFromPhone(page, /^Profile/, 'Profile', 'Edit profile')
    await expect(page.getByRole('dialog', { name: 'Edit profile' }).getByLabel('Your name')).toBeFocused()
    expect(await sidewaysScroll(page)).toBe(0)
    await shot(page, 'phone-edit-profile')
    await context.close()
  })

  test('change password: wrong current → message; right → toast; a second browser is signed out, this one is not', async ({ browser }) => {
    const { context, page } = await throwawayContext(browser, PHONE)
    const other = await browser.newContext()
    expect((await signInThrowaway(other.request)).ok()).toBe(true)
    expect((await command(other.request, 'identity/getAccount', {})).status()).toBe(200)

    // Phone: the dialog over the Profile sheet, with a wrong current password.
    await page.goto('/family')
    await openFromPhone(page, /^Profile/, 'Profile', 'Change password')
    let dialog = page.getByRole('dialog', { name: 'Change password' })
    await dialog.getByLabel('Current password').fill('Wrong#Pass1')
    await dialog.getByLabel('New password').fill(newPassword)
    await dialog.getByRole('button', { name: 'Change password' }).click()
    await expect(dialog.getByRole('alert')).toHaveText('That password isn’t right.')
    expect(await sidewaysScroll(page)).toBe(0)
    for (const name of ['Cancel', 'Close']) await expectHitArea(dialog.getByRole('button', { name }), name)
    await shot(page, 'phone-password-wrong')
    await toDesk(page)

    await card(page, 'Profile').getByRole('button', { name: 'Change password' }).click()
    dialog = page.getByRole('dialog', { name: 'Change password' })
    await expect(dialog.getByLabel('Current password')).toBeFocused()
    await expect(dialog.getByLabel('Current password')).toHaveAttribute('autocomplete', 'current-password')
    await expect(dialog.getByLabel('New password')).toHaveAttribute('autocomplete', 'new-password')
    await dialog.getByLabel('Current password').fill('Wrong#Pass1')
    await dialog.getByLabel('New password').fill(newPassword)
    await dialog.getByRole('button', { name: 'Change password' }).click()
    await expect(dialog.getByRole('alert')).toHaveText('That password isn’t right.')
    await shot(page, 'desk-password-wrong')

    await dialog.getByLabel('Current password').fill(password)
    await dialog.getByRole('button', { name: 'Change password' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByText('Password changed.')).toBeVisible()
    await shot(page, 'desk-password-changed')
    await page.setViewportSize(PHONE)
    await expect(page.getByText('Password changed.')).toBeVisible()
    await shot(page, 'phone-password-changed')
    password = newPassword

    // This device stays signed in; the other one is signed out at its next request.
    expect((await command(context.request, 'identity/getAccount', {})).status()).toBe(200)
    expect((await command(other.request, 'identity/getAccount', {})).status()).toBe(401)
    await page.setViewportSize(DESK)
    await page.reload()
    await expect(card(page, 'Profile').locator('.acc-big')).toHaveText('Test Parent', { timeout: 15000 })
    await other.close()
    await context.close()
  })

  test('download my data: the file parses and holds the account and the athlete', async ({ browser }) => {
    const { context, page } = await throwawayContext(browser)
    await page.goto('/family')
    const button = card(page, 'Privacy & data').getByRole('button', { name: 'Download my data' })
    await expect(button).toBeVisible({ timeout: 15000 })
    const [download] = await Promise.all([page.waitForEvent('download'), button.click()])
    const today = await page.evaluate(() => {
      const d = new Date()
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    })
    expect(download.suggestedFilename()).toBe(`be-sport-smart-data-${today}.json`)
    const file = await download.path()
    const data = JSON.parse(readFileSync(file as string, 'utf8')) as { account: { email: string; displayName: string }; sections: Record<string, unknown> }
    expect(data.account.email).toBe(email)
    expect(data.account.displayName).toBe('Test Parent')
    expect(JSON.stringify(data.sections)).toContain('"Testy"')
    await context.close()
  })

  test('sign out returns to sign-in', async ({ browser }) => {
    const { context, page } = await throwawayContext(browser)
    await page.goto('/family')
    await card(page, 'Sign out').getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/\/sign-in(\?reason=signed-out)?$/)
    expect((await command(context.request, 'identity/getAccount', {})).status()).toBe(401)
    await context.close()
  })

  test('delete: wrong password refused; right → signed out, toast, and the account can’t sign in', async ({ browser }) => {
    const { context, page } = await throwawayContext(browser, PHONE)
    const userId = (await (await command(context.request, 'identity/getUserInfo', {})).json() as { userId: string }).userId

    // Phone: the dialog over the Privacy & data sheet.
    await page.goto('/family')
    await openFromPhone(page, /^Privacy & data/, 'Privacy & data', 'Delete account and all cards')
    let dialog = page.getByRole('dialog', { name: 'Delete your account?' })
    await expect(dialog.getByLabel('Your password')).toBeFocused()
    expect(await sidewaysScroll(page)).toBe(0)
    for (const name of ['Cancel', 'Close']) await expectHitArea(dialog.getByRole('button', { name }), name)
    await shot(page, 'phone-delete-dialog')
    await toDesk(page)

    const opener = card(page, 'Privacy & data').getByRole('button', { name: 'Delete account and all cards' })
    await opener.click()
    dialog = page.getByRole('dialog', { name: 'Delete your account?' })
    await expect(dialog).toContainText('This deletes your account and every card on it: Testy’s scorecards, standings and growth history. It can’t be undone.')
    const field = dialog.getByLabel('Your password')
    await expect(field).toHaveAttribute('autocomplete', 'current-password')
    await expect(dialog.getByRole('button', { name: 'Delete account' })).toBeDisabled()
    await shot(page, 'desk-delete-dialog')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(opener).toBeFocused()
    await opener.click()

    await field.fill('Wrong#Pass1')
    await dialog.getByRole('button', { name: 'Delete account' }).click()
    await expect(dialog.getByRole('alert')).toHaveText('That password isn’t right.')
    await shot(page, 'desk-delete-wrong')
    expect((await command(context.request, 'identity/getAccount', {})).status()).toBe(200)

    await field.fill(password)
    await dialog.getByRole('button', { name: 'Delete account' }).click()
    // To `/`, which sends a guest on to /scorecard until G6's landing page.
    await expect(page).toHaveURL(/\/(scorecard)?$/)
    await expect(page.getByText('Your account was deleted.')).toBeVisible()
    deleted = true
    await shot(page, 'desk-deleted')
    await page.setViewportSize(PHONE)
    await expect(page.getByText('Your account was deleted.')).toBeVisible()
    await shot(page, 'phone-deleted')
    const left = await page.evaluate((id) => Object.keys(localStorage).filter((k) => k.startsWith('bss.') && k.endsWith(`.${id}`)), userId)
    expect(left).toEqual([])

    expect((await signInThrowaway(context.request)).ok()).toBe(false)
    await context.close()
  })
})
