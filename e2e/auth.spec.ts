import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'

import { type APIRequestContext, type Browser, type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test'

import { API, hasSeed, useLocalApi as routeApiToLocalhost } from './seed'
import { readLatestEmail, resetPathFrom } from './support/mail'
import { sidewaysScroll } from './support/mockAccount'

// G6-C2: sign in, create account, forgot password, Terms and Privacy, in a real browser against the local API.
// - Nothing here uses a seed password except one sign-in as Dana (the seed parent): it is typed into the page from
//   .seed-credentials and never printed. Everything that changes an account runs on THROWAWAY accounts
//   (g6c2-<random>@bss-seed.test, generated passwords that are never printed, no trace kept) that are deleted at the end.
// - The reset flow reads the emailed link from the local Pickup folder (e2e/support/mail.ts).
// - States the backend can't make on demand (429, offline, a slow answer) are answered in the browser (page.route).
// AUTH_SHOTS=<folder> saves the screenshots for the design check.

const DESK = { width: 1440, height: 900 }
const PHONE = { width: 375, height: 812 }

test.describe.configure({ mode: 'serial' })
// A traced run would keep the passwords typed into the page.
test.use({ trace: 'off', video: 'off', screenshot: 'off' })

const hex = () => randomBytes(5).toString('hex')
// Meets Identity's default rules (upper, lower, digit, symbol, 6+). Never printed.
const strong = (mark: string) => `${mark}!${randomBytes(9).toString('base64url')}a1`

async function shot(page: Page, name: string) {
  const dir = process.env.AUTH_SHOTS
  if (!dir) return
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity),
    undefined, { timeout: 3000 }).catch(() => undefined)
  await page.waitForTimeout(250)
  await page.screenshot({ path: `${dir}/${name}-${page.viewportSize()?.width ?? 0}.png`, fullPage: true })
}

/** The hit area of a control: its box, or its ::before layer when that is larger (.vh-hit). */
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

async function newPage(browser: Browser, viewport: { width: number; height: number }): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ viewport })
  await routeApiToLocalhost(context)
  return { context, page: await context.newPage() }
}

/** Answers one command in the browser (and its CORS preflight), after `delayMs`. */
async function answer(page: Page, command: string, status: number, body: object = {}, headers: Record<string, string> = {}, delayMs = 0) {
  await page.route(`**/api/v1/identity/${command}`, async (route) => {
    const origin = route.request().headers().origin ?? '*'
    const cors = {
      'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true',
      'access-control-allow-headers': 'content-type', 'access-control-expose-headers': 'retry-after',
    }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs))
    return route.fulfill({ status, headers: { ...cors, ...headers }, contentType: 'application/json', body: JSON.stringify(body) })
  })
}

async function offline(page: Page, command: string) {
  await page.route(`**/api/v1/identity/${command}`, (route) => route.abort('failed'))
}

async function noSideways(page: Page) {
  expect(await sidewaysScroll(page), 'sideways scroll').toBeLessThanOrEqual(0)
}

const deskOnly = (viewport: { width: number }) => viewport.width >= 960

for (const viewport of [DESK, PHONE]) {
  const size = `${viewport.width}`

  test.describe(`the way-in pages, signed out, ${size}`, () => {
    test(`sign in: default, field errors, wrong pair, provider failed, expired, signed out (${size})`, async ({ browser }) => {
      const { context, page } = await newPage(browser, viewport)
      await page.goto('/sign-in')
      await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible()
      await noSideways(page)
      await shot(page, 'sign-in-default')

      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await expect(page.getByText('Type your email.')).toBeVisible()
      await expect(page.getByText('Type your password.')).toBeVisible()
      await expect(page.getByLabel('Email')).toBeFocused()
      await noSideways(page)
      await shot(page, 'sign-in-field-errors')

      // A pair that cannot exist: the real API answers 401, and the page never shows the server's words.
      await page.getByLabel('Email').fill(`nobody-${hex()}@bss-seed.test`)
      await page.getByLabel('Password', { exact: true }).fill(strong('Zz'))
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      const alert = page.getByRole('alert')
      await expect(alert).toContainText('That email and password don’t match. Try again or reset your password.')
      await expect(alert).toBeFocused()
      await expect(page.getByText('Invalid email or password')).toHaveCount(0)
      await expect(page).toHaveURL(/\/sign-in$/)
      await noSideways(page)
      await shot(page, 'sign-in-wrong-pair')

      await page.goto('/sign-in?error=provider')
      await expect(page.getByText('Google or GitHub sign-in didn’t finish.')).toBeVisible()
      await shot(page, 'sign-in-provider-failed')

      await page.goto('/sign-in?reason=expired&next=%2Fstandings')
      await expect(page.getByText('You were signed out.')).toBeVisible()
      await expect(page.getByText('Sign in to carry on.')).toBeVisible()
      await shot(page, 'sign-in-expired')

      await page.goto('/sign-in?reason=signed-out')
      await expect(page.getByText('You’re signed out.')).toBeVisible()
      await shot(page, 'sign-in-signed-out')
      await context.close()
    })

    test(`sign in: pending, too many tries, offline (${size})`, async ({ browser }) => {
      const { context, page } = await newPage(browser, viewport)
      await page.goto('/sign-in')
      await page.getByLabel('Email').fill(`nobody-${hex()}@bss-seed.test`)
      await page.getByLabel('Password', { exact: true }).fill(strong('Zz'))

      await answer(page, 'signIn', 401, { detail: 'Invalid email or password.' }, {}, 2500)
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      const working = page.getByRole('button', { name: 'Signing in…' })
      await expect(working).toBeDisabled()
      await expect(page.getByRole('button', { name: /Continue with Google/ })).toBeDisabled()
      await shot(page, 'sign-in-pending')
      await expect(page.getByRole('alert')).toBeVisible({ timeout: 8000 })
      await page.unroute('**/api/v1/identity/signIn')

      await answer(page, 'signIn', 429, { code: 'RateLimited' }, { 'retry-after': '60' })
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await expect(page.getByRole('alert')).toContainText('Too many tries. Try again in 60 seconds.')
      await noSideways(page)
      await shot(page, 'sign-in-too-many')
      await page.unroute('**/api/v1/identity/signIn')

      await offline(page, 'signIn')
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await expect(page.getByRole('alert')).toContainText('You’re offline. Nothing was sent.')
      await expect(page.getByRole('alert').getByRole('button', { name: 'Retry' })).toBeVisible()
      await expect(page.getByLabel('Email')).not.toHaveValue('')
      await shot(page, 'sign-in-offline')
      await context.close()
    })

    test(`create account: default, field errors, checklist, guest card, pending (${size})`, async ({ browser }) => {
      const { context, page } = await newPage(browser, viewport)
      await page.goto('/sign-up')
      await expect(page.getByRole('heading', { level: 1, name: 'Create a free account' })).toBeVisible()
      await expect(page.getByLabel(/first name|last name/i)).toHaveCount(0)
      await noSideways(page)
      await shot(page, 'sign-up-default')

      await page.getByRole('button', { name: 'Create free account' }).click()
      await expect(page.getByText('Type your email.')).toBeVisible()
      await expect(page.getByText('Type your password.')).toBeVisible()
      await shot(page, 'sign-up-field-errors')

      await page.getByLabel('Email').fill(`new-${hex()}@bss-seed.test`)
      await page.getByLabel('Password', { exact: true }).fill('Tryout')
      const rule = (name: string) => page.locator(`li[data-rule="${{ 'A capital letter': 'upper', 'A number': 'digit', 'A symbol': 'symbol' }[name]}"]`)
      await expect(rule('A capital letter')).toHaveAttribute('data-ok', 'true')
      await expect(rule('A number')).toHaveAttribute('data-ok', 'false')
      await page.getByRole('button', { name: 'Create free account' }).click()
      await expect(page.getByText('Your password needs every item in the list.')).toBeVisible()
      await expect(page.getByText('Tick the box to agree.')).toBeVisible()
      await shot(page, 'sign-up-rules-and-consent')

      await page.getByLabel('Password', { exact: true }).fill('Tryout-2026!')
      await expect(rule('A symbol')).toHaveAttribute('data-ok', 'true')
      await page.getByRole('checkbox').check()
      await shot(page, 'sign-up-ready')

      await answer(page, 'signUp', 204, {}, {}, 2500)
      await page.getByRole('button', { name: 'Create free account' }).click()
      await expect(page.getByRole('button', { name: 'Creating…' })).toBeDisabled()
      await shot(page, 'sign-up-pending')
      await context.close()
    })

    test(`create account and sign in, from a guest card (${size})`, async ({ browser }) => {
      const { context, page } = await newPage(browser, viewport)
      await page.goto('/dev/auth?page=signUp&card=1')
      await expect(page.getByText('Your card comes with you.')).toBeVisible()
      await expect(page.getByText('4 boxes filled: Height, Weight, Wing span, Long jump.')).toBeVisible()
      if (deskOnly(viewport)) await expect(page.getByTestId('saved-card')).toContainText('Your card is saved for Mia. Sign in or create an account and it becomes her card.')
      await noSideways(page)
      await shot(page, 'sign-up-guest-card')
      await page.getByLabel('Password', { exact: true }).fill('Tryout')
      await shot(page, 'sign-up-guest-card-typing')

      await page.goto('/dev/auth?page=signIn&card=1')
      await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible()
      await shot(page, 'sign-in-guest-card')
      await context.close()
    })

    test(`forgot password: request, sent, too many tries, offline (${size})`, async ({ browser }) => {
      const { context, page } = await newPage(browser, viewport)
      await page.goto('/forgot-password')
      await expect(page.getByRole('heading', { level: 1, name: 'Forgot password' })).toBeVisible()
      await noSideways(page)
      await shot(page, 'forgot-request')

      await page.getByRole('button', { name: 'Send link' }).click()
      await expect(page.getByText('Type your email.')).toBeVisible()

      await page.getByLabel('Email').fill('dana@parker.test')
      await answer(page, 'requestPasswordReset', 429, { code: 'RateLimited' }, { 'retry-after': '900' })
      await page.getByRole('button', { name: 'Send link' }).click()
      await expect(page.getByRole('alert')).toContainText('Too many tries. Try again in 15 minutes.')
      await shot(page, 'forgot-too-many')
      await page.unroute('**/api/v1/identity/requestPasswordReset')

      await offline(page, 'requestPasswordReset')
      await page.getByRole('button', { name: 'Send link' }).click()
      await expect(page.getByRole('alert')).toContainText('You’re offline. Nothing was sent.')
      await shot(page, 'forgot-offline')
      await page.unroute('**/api/v1/identity/requestPasswordReset')

      // The answer is 204 for any address, so this one is answered in the browser: nothing is queued for a seed address.
      await answer(page, 'requestPasswordReset', 204)
      await page.getByRole('alert').getByRole('button', { name: 'Retry' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeFocused()
      await expect(page.getByText('d…@parker.test')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Send again' })).toBeDisabled()
      await expect(page.getByText(/Send again in 0:5\d|Send again in 1:00/)).toBeVisible()
      await noSideways(page)
      await shot(page, 'forgot-sent')
      await context.close()
    })

    for (const [path, title] of [['/terms', 'Terms'], ['/privacy', 'Privacy']] as const) {
      test(`${title}: summary first, full text after, a slim bar (${size})`, async ({ browser }) => {
        const { context, page } = await newPage(browser, viewport)
        await page.goto(path)
        await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
        await expect(page.getByRole('heading', { level: 2, name: 'In plain words' })).toBeVisible()
        await expect(page.getByRole('heading', { level: 2, name: 'The full text' })).toBeVisible()
        await expect(page.getByText(/Last updated 1 December 2026/)).toBeVisible()
        await expect(page.getByRole('banner').getByRole('link', { name: 'Sign in' })).toBeVisible()
        await expect(page.getByRole('banner').getByRole('link', { name: 'Be Sport Smart, Home' })).toHaveAttribute('href', '/')
        await expectHitArea(page.getByRole('banner').getByRole('link', { name: 'Sign in' }), 'Sign in')
        await expectHitArea(page.getByRole('banner').getByRole('link', { name: 'Be Sport Smart, Home' }), 'logo')
        await noSideways(page)
        await shot(page, path.slice(1))
        await context.close()
      })
    }

    test(`44 px hit areas on sign in and create account (${size})`, async ({ browser }) => {
      const { context, page } = await newPage(browser, viewport)
      await page.goto('/sign-in')
      for (const [what, locator] of [
        ['Email', page.getByLabel('Email')],
        ['Password', page.getByLabel('Password', { exact: true })],
        ['Show password', page.getByRole('button', { name: 'Show password' })],
        ['Forgot password?', page.getByRole('link', { name: 'Forgot password?' })],
        ['Sign in', page.getByRole('button', { name: 'Sign in', exact: true })],
        ['Google', page.getByRole('button', { name: /Continue with Google/ })],
        ['GitHub', page.getByRole('button', { name: /Continue with GitHub/ })],
        ['Create a free account', page.getByRole('link', { name: 'Create a free account' })],
        ['Terms', page.getByRole('link', { name: 'Terms' })],
        ['Privacy', page.getByRole('link', { name: 'Privacy' })],
      ] as const) await expectHitArea(locator, what)
      if (deskOnly(viewport)) await expectHitArea(page.getByRole('link', { name: 'Home' }), 'Home')
      else await expectHitArea(page.getByRole('link', { name: 'Be Sport Smart, Home' }), 'logo')

      await page.goto('/sign-up')
      for (const [what, locator] of [
        ['Email', page.getByLabel('Email')],
        ['Password', page.getByLabel('Password', { exact: true })],
        ['Show password', page.getByRole('button', { name: 'Show password' })],
        ['Consent', page.getByRole('checkbox')],
        ['Create free account', page.getByRole('button', { name: 'Create free account' })],
        ['Sign in', page.getByRole('link', { name: 'Sign in' })],
      ] as const) await expectHitArea(locator, what)

      await page.goto('/forgot-password')
      for (const [what, locator] of [
        ['Email', page.getByLabel('Email')],
        ['Send link', page.getByRole('button', { name: 'Send link' })],
        ['Back to sign in', page.getByRole('link', { name: 'Back to sign in' })],
      ] as const) await expectHitArea(locator, what)
      await context.close()
    })
  })
}

test.describe('keyboard and focus', () => {
  const SIGN_IN_ORDER = ['Home', 'Email', 'Password', 'Show password', 'Forgot password?', 'Sign in', 'Continue with Google', 'Continue with GitHub',
    'Create a free account', 'Terms', 'Privacy']

  async function activeName(page: Page): Promise<string> {
    return page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el) return ''
      const label = el.getAttribute('aria-label')
      const byLabel = el.id ? document.querySelector(`label[for="${el.id}"]`)?.textContent : null
      return (label ?? byLabel ?? el.textContent ?? '').replace(/\s+/g, ' ').trim()
    })
  }

  async function focusRingVisible(page: Page): Promise<boolean> {
    return page.evaluate(() => {
      const el = document.activeElement as HTMLElement
      const style = getComputedStyle(el)
      const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2
      const ring = style.boxShadow !== 'none' && /rgba?\(/.test(style.boxShadow) && style.boxShadow.includes('4px')
      // The consent box and the show-password button draw the ring on a sibling or the control itself.
      const sibling = el.nextElementSibling ? getComputedStyle(el.nextElementSibling).outlineStyle !== 'none' : false
      return outline || ring || sibling
    })
  }

  test('sign in: Tab walks the page in reading order, every stop shows where it is; Enter in a field sends the form', async ({ browser }) => {
    const { context, page } = await newPage(browser, DESK)
    await page.goto('/sign-in')
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible()
    const seen: string[] = []
    for (let i = 0; i < SIGN_IN_ORDER.length; i++) {
      await page.keyboard.press('Tab')
      seen.push(await activeName(page))
      expect(await focusRingVisible(page), `focus ring on ${seen[seen.length - 1]}`).toBe(true)
    }
    expect(seen.map((n) => n.replace(/^.*(Continue with (Google|GitHub))$/i, '$1').replace(/^(G|GH)\s*/, ''))).toEqual(SIGN_IN_ORDER)

    await page.getByLabel('Email').fill(`nobody-${hex()}@bss-seed.test`)
    await page.getByLabel('Password', { exact: true }).fill(strong('Zz'))
    await page.keyboard.press('Enter')
    await expect(page.getByRole('alert')).toContainText('That email and password don’t match.')
    await expect(page.getByRole('alert')).toBeFocused()
    // Shift+Tab goes back to the form from the message.
    await page.keyboard.press('Shift+Tab')
    expect(await activeName(page)).toBe('Home')
    await context.close()
  })

  test('sign in: show and hide the password from the keyboard', async ({ browser }) => {
    const { context, page } = await newPage(browser, PHONE)
    await page.goto('/sign-in')
    await page.getByLabel('Password', { exact: true }).fill('abc')
    await page.getByLabel('Password', { exact: true }).press('Tab')
    await expect(page.getByRole('button', { name: 'Show password' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text')
    await expect(page.getByRole('button', { name: 'Hide password' })).toBeFocused()
    await page.keyboard.press('Space')
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'password')
    await context.close()
  })

  test('create account: Tab reaches the consent box, Space ticks it, Enter in the password sends the form', async ({ browser }) => {
    const { context, page } = await newPage(browser, DESK)
    await page.goto('/sign-up')
    await page.getByLabel('Email').fill(`new-${hex()}@bss-seed.test`)
    await page.getByLabel('Password', { exact: true }).fill('Tryout')
    await page.keyboard.press('Tab') // show password
    await page.keyboard.press('Tab') // the consent box (the checklist is not a stop)
    await expect(page.getByRole('checkbox')).toBeFocused()
    expect(await focusRingVisible(page) || await page.locator('.au-check > input:focus-visible + .au-cbx').count() === 1).toBe(true)
    await page.keyboard.press('Space')
    await expect(page.getByRole('checkbox')).toBeChecked()
    await page.getByLabel('Password', { exact: true }).press('Enter')
    await expect(page.getByText('Your password needs every item in the list.')).toBeVisible()
    await context.close()
  })
})

test.describe('real accounts: create, sign out, sign in, reset', () => {
  test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')

  const created = { email: `g6c2-${hex()}@bss-seed.test`, password: strong('Ui'), deleted: false }
  const reset = { email: `g6c2-${hex()}@bss-seed.test`, password: strong('Rs'), newPassword: strong('Nw'), deleted: false }
  const known = new Set<{ email: string; passwords: string[] }>()

  const seedValue = (key: string): string => {
    const path = process.env.BSS_SEED_CREDENTIALS ?? `${process.env.HOME}/projects/run/be-sport-smart/.seed-credentials`
    const line = readFileSync(path, 'utf8').split('\n').find((l) => l.startsWith(`${key}=`))
    return line ? line.slice(line.indexOf('=') + 1).trim() : ''
  }

  async function signUpApi(request: APIRequestContext, email: string, password: string) {
    const response = await request.post(`${API}/api/v1/identity/signUp`, { data: { email, password } })
    expect(response.ok(), `sign-up answered ${response.status()}`).toBe(true)
  }

  // Never leave a throwaway behind, whatever failed.
  test.afterAll(async ({ playwright }) => {
    const request = await playwright.request.newContext()
    for (const account of known) {
      for (const password of account.passwords) {
        const signedIn = await request.post(`${API}/api/v1/identity/signIn`, { data: { email: account.email, password } })
        if (signedIn.ok()) {
          await request.post(`${API}/api/v1/identity/deleteAccount`, { data: { password } })
          await request.post(`${API}/api/v1/identity/signOut`, { data: {} })
          break
        }
      }
    }
    await request.dispose()
  })

  test('create an account in the page: signed in straight away, then "Name your first athlete"', async ({ browser }) => {
    known.add({ email: created.email, passwords: [created.password] })
    const { context, page } = await newPage(browser, DESK)
    await page.goto('/sign-up')
    await page.getByLabel('Email').fill(created.email)
    await page.getByLabel('Password', { exact: true }).fill(created.password)
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Create free account' }).click()
    await expect(page).toHaveURL(/\/family$/, { timeout: 20_000 })
    await expect(page.getByRole('heading', { level: 1, name: 'Name your first athlete' })).toBeVisible()
    await expect(page.getByText(/account created/i)).toHaveCount(0)
    await context.close()
  })

  test('email already used: the page says so, with Sign in and reset links', async ({ browser }) => {
    const { context, page } = await newPage(browser, DESK)
    await page.goto('/sign-up')
    await page.getByLabel('Email').fill(created.email)
    await page.getByLabel('Password', { exact: true }).fill(created.password)
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Create free account' }).click()
    const alert = page.getByRole('alert')
    await expect(alert).toContainText('There’s already an account with this email. Sign in or reset your password.')
    await expect(alert.getByRole('link', { name: 'reset your password' })).toHaveAttribute('href', '/forgot-password')
    await expect(page).toHaveURL(/\/sign-up$/)
    await shot(page, 'sign-up-email-used')
    await page.setViewportSize(PHONE)
    await noSideways(page)
    await shot(page, 'sign-up-email-used')
    await context.close()
  })

  test('sign out, then sign in again and land back where you were', async ({ browser }) => {
    const { context, page } = await newPage(browser, DESK)
    await page.goto('/sign-in?reason=expired&next=%2Ffamily')
    await page.getByLabel('Email').fill(created.email)
    await page.getByLabel('Password', { exact: true }).fill(created.password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page).toHaveURL(/\/family$/, { timeout: 20_000 })
    await expect(page.getByRole('heading', { level: 1, name: 'Name your first athlete' })).toBeVisible()

    // Sign out from the Account section, which sends the parent to sign in with a short note.
    await page.getByRole('button', { name: 'Sign out' }).first().click()
    const confirm = page.getByRole('dialog')
    if (await confirm.count()) await confirm.getByRole('button', { name: /Sign out/ }).click()
    await expect(page).toHaveURL(/\/sign-in\?reason=signed-out$/, { timeout: 15_000 })
    await expect(page.getByText('You’re signed out.')).toBeVisible()

    // An address outside this site as `next` is ignored: the parent lands on the usual page.
    await page.goto('/sign-in?next=%2F%2Fevil.example')
    await page.getByLabel('Email').fill(created.email)
    await page.getByLabel('Password', { exact: true }).fill(created.password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page).toHaveURL(/\/family$/, { timeout: 20_000 })
    expect(new URL(page.url()).origin).toBe(new URL(process.env.E2E_BASE_URL ?? 'http://localhost:5174').origin)
    await context.close()
  })

  test('Dana signs in from the page (the seed password is typed, never printed)', async ({ browser }) => {
    const { context, page } = await newPage(browser, PHONE)
    await page.goto('/sign-in?next=%2Fstandings')
    await page.getByLabel('Email').fill(seedValue('SEED_PARENT_EMAIL'))
    await page.getByLabel('Password', { exact: true }).fill(seedValue('SEED_PARENT_PASSWORD'))
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page).toHaveURL(/\/standings$/, { timeout: 20_000 })
    await context.close()
  })

  /** Draws the step at 1440, then at 375 (checking it doesn't scroll sideways), and leaves the page at 1440. */
  async function bothSizes(page: Page, name: string) {
    await page.setViewportSize(DESK)
    await noSideways(page)
    await shot(page, name)
    await page.setViewportSize(PHONE)
    await noSideways(page)
    await shot(page, name)
    await page.setViewportSize(DESK)
  }

  // One real request to RequestPasswordReset per run: the server allows 5 per 15 minutes from one address, so the
  // 1440 and 375 views of each step come from the same flow (the page is resized between them).
  test('forgot password end to end: request, the emailed link, a new password, sign in; the link works once', async ({ browser, playwright }) => {
    known.add({ email: reset.email, passwords: [reset.password, reset.newPassword] })
    const api = await playwright.request.newContext()
    await signUpApi(api, reset.email, reset.password)
    await api.dispose()

    const { context, page } = await newPage(browser, DESK)
    await page.goto('/forgot-password')
    await page.getByLabel('Email').fill(reset.email)
    const requestedAt = Date.now()
    await page.getByRole('button', { name: 'Send link' }).click()
    const sent = page.getByRole('heading', { level: 1, name: 'Check your email' })
    const limited = page.getByRole('alert').filter({ hasText: 'Too many tries' })
    await expect(sent.or(limited)).toBeVisible()
    test.skip(await limited.isVisible(), 'RequestPasswordReset allows 5 requests per 15 minutes from one address: that limit was reached by earlier runs. Try again later.')
    await expect(page.getByTestId('sent-text')).toContainText('g…@bss-seed.test')
    await expect(page.getByTestId('sent-text')).not.toContainText(reset.email)
    await bothSizes(page, 'forgot-sent-real')

    const email = await readLatestEmail({ template: 'password-reset', to: reset.email, since: requestedAt })
    expect(email.subject).toBe('Reset your Be Sport Smart password')
    const path = resetPathFrom(email)

    // Open the link (its host is the stack's Frontend__BaseUrl; this run's host replaces it) in a new tab.
    const tab = await context.newPage()
    await tab.goto(path)
    await expect(tab.getByRole('heading', { level: 1, name: 'Set a new password' })).toBeVisible()
    // The fragment is gone from the address bar, and the page is the bare path.
    expect(new URL(tab.url()).hash).toBe('')
    expect(new URL(tab.url()).pathname).toBe('/forgot-password')
    expect(await tab.evaluate(() => window.location.hash)).toBe('')
    await tab.getByLabel('New password', { exact: true }).fill('Tryout')
    await bothSizes(tab, 'forgot-new-password')
    await tab.getByLabel('New password', { exact: true }).fill(reset.newPassword)
    await tab.getByLabel('Confirm', { exact: true }).fill(reset.newPassword)
    await expectHitArea(tab.getByLabel('Confirm', { exact: true }), 'Confirm')
    await expectHitArea(tab.getByRole('button', { name: 'Save password' }), 'Save password')
    await bothSizes(tab, 'forgot-new-password-filled')
    await tab.getByRole('button', { name: 'Save password' }).click()
    await expect(tab.getByRole('heading', { level: 1, name: 'Password changed.' })).toBeVisible()
    await expectHitArea(tab.getByRole('link', { name: 'Sign in' }), 'Sign in')
    await bothSizes(tab, 'forgot-done')

    await tab.getByRole('link', { name: 'Sign in' }).click()
    await expect(tab).toHaveURL(/\/sign-in$/)
    await tab.getByLabel('Email').fill(reset.email)
    await tab.getByLabel('Password', { exact: true }).fill(reset.newPassword)
    await tab.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(tab).toHaveURL(/\/family$/, { timeout: 20_000 })

    // The old password no longer works, and the same link is spent: the page says it has expired.
    const probe = await playwright.request.newContext()
    expect((await probe.post(`${API}/api/v1/identity/signIn`, { data: { email: reset.email, password: reset.password } })).status()).toBe(401)
    await probe.dispose()
    const spent = await newPage(browser, DESK)
    await spent.page.goto(path)
    await spent.page.getByLabel('New password', { exact: true }).fill(reset.newPassword)
    await spent.page.getByLabel('Confirm', { exact: true }).fill(reset.newPassword)
    await spent.page.getByRole('button', { name: 'Save password' }).click()
    await expect(spent.page.getByRole('heading', { level: 1, name: 'This link has expired or was already used.' })).toBeVisible()
    await expectHitArea(spent.page.getByRole('button', { name: 'Send a new link' }), 'Send a new link')
    await bothSizes(spent.page, 'forgot-expired')
    await spent.page.getByRole('button', { name: 'Send a new link' }).click()
    await expect(spent.page.getByRole('heading', { level: 1, name: 'Forgot password' })).toBeVisible()
    await spent.context.close()
    await context.close()
  })
})
