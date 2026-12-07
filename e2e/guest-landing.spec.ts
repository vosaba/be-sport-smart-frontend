import { randomBytes } from 'node:crypto'

import { type APIRequestContext, type Browser, type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test'

import { API, hasSeed, useLocalApi as routeApiToLocalhost } from './seed'
import { sidewaysScroll } from './support/mockAccount'

// G6-C4: the landing page, the "you need an account" prompt, "Keep your card" and saving the guest card on sign-up, in a
// real browser against the local API. Only the made-up children "Mia" and "Zoe" are typed.
// The import flows run on THROWAWAY accounts (g6c4-<random>@bss-seed.test, generated passwords that are never printed, no
// trace kept) that are deleted at the end (and in afterAll, whatever failed).
// G6C4_SHOTS=<folder> also saves the screenshots for the design check.

const DESK = { width: 1440, height: 900 }
const PHONE = { width: 375, height: 812 }

test.describe.configure({ mode: 'serial' })
test.use({ trace: 'off', video: 'off', screenshot: 'off' })

const hex = () => randomBytes(5).toString('hex')
// Meets Identity's default rules (upper, lower, digit, symbol, 6+). Never printed.
const strong = (mark: string) => `${mark}!${randomBytes(9).toString('base64url')}a1`

async function shot(page: Page, name: string, fullPage = false) {
  const dir = process.env.G6C4_SHOTS
  if (!dir) return
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity),
    undefined, { timeout: 3000 }).catch(() => undefined)
  await page.waitForTimeout(250)
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage })
}

async function expectHit(locator: Locator, what: string) {
  const box = await locator.boundingBox()
  expect(box, what).not.toBeNull()
  expect(box!.width, `${what} width`).toBeGreaterThanOrEqual(44)
  expect(box!.height, `${what} height`).toBeGreaterThanOrEqual(44)
}

/** The hit area of a control: its box, or a ::before / ::after layer when that is larger (inline links, small buttons). */
async function expectHitArea(locator: Locator, what: string) {
  const size = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    let h = r.height
    let w = r.width
    for (const pseudo of ['::before', '::after']) {
      const s = getComputedStyle(el, pseudo)
      if (s.content !== 'none' && s.height !== 'auto') { h = Math.max(h, parseFloat(s.height)); w = Math.max(w, parseFloat(s.width) || 0) }
    }
    return { width: Math.max(w, r.width), height: h }
  })
  expect(size.height, `${what} height`).toBeGreaterThanOrEqual(44)
}

async function noSideways(page: Page) {
  expect(await sidewaysScroll(page), 'sideways scroll').toBeLessThanOrEqual(0)
}

async function newGuest(browser: Browser, viewport: { width: number; height: number }): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ viewport })
  await routeApiToLocalhost(context)
  return { context, page: await context.newPage() }
}

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Who are you measuring?' })

async function startCard(page: Page, name = 'Mia', month = 'March', yearsOld = 11, gender: 'Girl' | 'Boy' = 'Girl') {
  const s = sheet(page)
  await s.getByRole('textbox', { name: 'First name or nickname' }).fill(name)
  await s.getByRole('combobox', { name: 'Birth month' }).selectOption({ label: month })
  await s.getByRole('combobox', { name: 'Birth year' }).selectOption(String(new Date().getFullYear() - yearsOld))
  await s.getByRole('button', { name: gender }).click()
  await s.getByRole('button', { name: 'Start the card' }).click()
  await expect(s).toBeHidden()
}

async function stamp(page: Page, name: string, box: string, value: string) {
  await page.getByRole('button', { name: new RegExp(`^${box}`) }).first().click()
  const slip = page.getByRole('group', { name: new RegExp(`^Entry slip: ${name}, ${box}`) })
  await slip.getByRole('textbox').fill(value)
  await slip.getByRole('button', { name: 'Stamp it' }).click()
  await expect(slip).toBeHidden()
}

const MIA_BOXES: Array<[string, string]> = [['Height', '148'], ['Weight', '38'], ['Wing span', '151'], ['Long jump', '162']]

async function fillMia(page: Page) {
  await page.goto('/scorecard')
  await startCard(page)
  for (const [box, value] of MIA_BOXES) await stamp(page, 'Mia', box, value)
}

// ------------------------------------------------------------------------------------------------ the landing

test.describe('the landing, 1440', () => {
  test.use({ viewport: DESK })

  test('a guest sees the promise, one start button and the data line; the bar and the footer work', async ({ browser }) => {
    const { context, page } = await newGuest(browser, DESK)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: 'There’s a sport with your name on it.' })).toBeVisible()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByText(/ranks 33 sports by how well they fit/)).toBeVisible()
    await expect(page.getByText('No account needed.')).toBeVisible()
    await expect(page.getByText(/Your child’s card stays on this device until you create a free account\./)).toBeVisible()
    await expect(page.getByRole('link', { name: 'How we handle children’s data' })).toHaveAttribute('href', '/privacy')
    await expect(page.getByRole('heading', { level: 3 })).toHaveText(['Fill the card', 'Watch the standings', 'Sharpen at Combine Day'])
    await expect(page).toHaveTitle('Be Sport Smart: find the sports that fit your child')
    await noSideways(page)
    await shot(page, 'landing-1440', true)

    const bar = page.getByRole('banner')
    await expect(bar.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in')
    await expect(bar.getByRole('link', { name: 'Create free account' })).toHaveAttribute('href', '/sign-up')
    await expect(bar.getByRole('link', { name: 'Combine Day' })).toHaveAttribute('href', '/combine-day')
    await bar.getByRole('link', { name: 'How it works' }).click()
    await expect(page).toHaveURL(/#how$/)
    await expect(page.locator('#how')).toBeInViewport()

    for (const [what, loc] of [
      ['Start a free scorecard', page.getByRole('button', { name: 'Start a free scorecard' })],
      ['Sign in', bar.getByRole('link', { name: 'Sign in' })],
      ['Create free account', bar.getByRole('link', { name: 'Create free account' })],
      ['How it works', bar.getByRole('link', { name: 'How it works' })],
      ['Combine Day', bar.getByRole('link', { name: 'Combine Day' })],
    ] as const) await expectHit(loc, what)
    for (const [what, loc] of [
      ['data link', page.getByRole('link', { name: 'How we handle children’s data' })],
      ['Terms', page.getByRole('contentinfo').getByRole('link', { name: 'Terms' })],
      ['Privacy', page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' })],
    ] as const) await expectHitArea(loc, what)
    expect(errors).toEqual([])
    await context.close()
  })

  test('keyboard: Tab reaches Start, Enter opens the scorecard with the welcome sheet, and focus lands in the sheet', async ({ browser }) => {
    const { context, page } = await newGuest(browser, DESK)
    await page.goto('/')
    const start = page.getByRole('button', { name: 'Start a free scorecard' })
    await expect(start).toBeVisible()
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press('Tab')
      if (await start.evaluate((el) => el === document.activeElement)) break
    }
    await expect(start).toBeFocused()
    expect(await start.evaluate((el) => getComputedStyle(el).outlineStyle !== 'none' || getComputedStyle(el).boxShadow !== 'none')).toBe(true)
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/scorecard$/)
    await expect(sheet(page)).toBeVisible()
    await expect(sheet(page).getByRole('textbox', { name: 'First name or nickname' })).toBeFocused()
    await context.close()
  })

  test('a returning guest: "Continue Mia’s card", boxes kept on this device, Start over after a confirm, with Undo', async ({ browser }) => {
    const { context, page } = await newGuest(browser, DESK)
    await fillMia(page)
    await page.goto('/')
    await expect(page.getByText('Welcome back')).toBeVisible()
    await expect(page.getByText('4 boxes filled · kept on this device')).toBeVisible()
    await shot(page, 'landing-returning-1440')
    await expectHitArea(page.getByRole('button', { name: 'Start over' }), 'Start over')
    await page.getByRole('button', { name: 'Start over' }).click()
    const confirm = page.getByRole('dialog', { name: 'Start over?' })
    await expect(confirm).toBeVisible()
    await shot(page, 'landing-start-over-1440')
    await confirm.getByRole('button', { name: 'Keep the card' }).click()
    await expect(confirm).toBeHidden()
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bss.guestCard.v1') as string).state.name)).toBe('Mia')
    await page.getByRole('button', { name: 'Start over' }).click()
    await confirm.getByRole('button', { name: 'Clear card' }).click()
    await expect(page.getByRole('button', { name: 'Start a free scorecard' })).toBeVisible()
    await page.getByRole('button', { name: 'Undo' }).click()
    await page.getByRole('button', { name: 'Continue Mia’s card' }).click()
    await expect(page).toHaveURL(/\/scorecard$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Mia’s tryout scorecard' })).toBeVisible()
    await context.close()
  })

  test('the prompt: Add another child, a Growth sample; the card on the scorecard asks after three boxes', async ({ browser }) => {
    const { context, page } = await newGuest(browser, DESK)
    await page.goto('/scorecard')
    await startCard(page)
    for (const [box, value] of MIA_BOXES.slice(0, 2)) await stamp(page, 'Mia', box, value)
    await expect(page.getByTestId('keep-card')).toHaveCount(0)
    await stamp(page, 'Mia', MIA_BOXES[2][0], MIA_BOXES[2][1])
    await expect(page.getByTestId('keep-card')).toBeVisible()
    await shot(page, 'scorecard-keep-1440', true)
    await expect(page.getByTestId('keep-card').getByRole('link', { name: 'Create free account' })).toHaveAttribute('href', '/sign-up?next=%2Fscorecard')
    await page.getByTestId('keep-card').getByRole('button', { name: 'Not now' }).click()
    await expect(page.getByTestId('keep-card')).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Mia’s tryout scorecard' })).toBeVisible()
    await expect(page.getByTestId('keep-card')).toHaveCount(0)

    await page.getByRole('button', { name: 'Add another child' }).first().click()
    const prompt = page.getByRole('dialog', { name: 'Create a free account to add another child.' })
    await expect(prompt).toBeVisible()
    await expect(prompt.getByText('Mia’s card comes with you.')).toBeVisible()
    await expect(prompt.getByText('Everything on the card so far stays: 3 boxes filled. It becomes your first athlete.')).toBeVisible()
    await shot(page, 'prompt-add-athlete-1440')
    await prompt.getByRole('button', { name: 'Not now' }).click()
    await expect(prompt).toBeHidden()

    await page.goto('/growth')
    await page.getByTestId('growth-guest-keep').getByRole('button', { name: 'Create free account' }).click()
    const growth = page.getByRole('dialog', { name: 'Create a free account to see every growth number.' })
    await expect(growth).toBeVisible()
    await shot(page, 'prompt-growth-1440')
    await growth.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fgrowth&intent=growth$/)
    expect(page.url()).not.toContain('Mia')
    await context.close()
  })
})

test.describe('the landing, 375', () => {
  test.use({ viewport: PHONE })

  test('logo and Sign in; the hero; the start card; the steps; no sideways scroll; 44 px targets', async ({ browser }) => {
    const { context, page } = await newGuest(browser, PHONE)
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: 'There’s a sport with your name on it.' })).toBeVisible()
    await noSideways(page)
    const bar = page.getByRole('banner')
    await expect(bar.getByRole('link', { name: 'Sign in' })).toBeVisible()
    await expect(bar.getByRole('link', { name: 'Create free account' })).toBeHidden()
    await expectHit(bar.getByRole('link', { name: 'Sign in' }), 'Sign in')
    await expectHit(bar.getByRole('link', { name: /Be Sport Smart/ }), 'logo')
    await expectHit(page.getByRole('button', { name: 'Start a free scorecard' }), 'Start')
    await expectHitArea(page.getByRole('link', { name: 'How we handle children’s data' }), 'data link')
    await expectHitArea(page.getByRole('contentinfo').getByRole('link', { name: 'Terms' }), 'Terms')
    await expectHitArea(page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' }), 'Privacy')
    await expect(page.getByRole('heading', { level: 3 })).toHaveText(['Fill the card', 'Watch the standings', 'Sharpen at Combine Day'])
    await shot(page, 'landing-375', true)

    await page.getByRole('button', { name: 'Start a free scorecard' }).click()
    await expect(sheet(page)).toBeVisible()
    await noSideways(page)
    await context.close()
  })

  test('a returning guest, and the prompt as a bottom sheet for its three reasons', async ({ browser }) => {
    const { context, page } = await newGuest(browser, PHONE)
    await fillMia(page)
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Continue Mia’s card' })).toBeVisible()
    await noSideways(page)
    await expectHit(page.getByRole('button', { name: 'Continue Mia’s card' }), 'Continue')
    await expectHitArea(page.getByRole('button', { name: 'Start over' }), 'Start over')
    await shot(page, 'landing-returning-375', true)

    await page.goto('/scorecard')
    await page.getByRole('button', { name: 'Add another child' }).first().click()
    const prompt = page.getByRole('dialog', { name: 'Create a free account to add another child.' })
    await expect(prompt).toBeVisible()
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'))
    for (const name of ['Create free account', 'Sign in', 'Not now']) await expectHit(prompt.getByRole('button', { name }), name)
    await expectHit(prompt.getByRole('button', { name: 'Close' }), 'Close')
    await noSideways(page)
    await shot(page, 'prompt-add-athlete-375')
    // Keyboard: focus is inside the sheet, and Escape closes it.
    expect(await prompt.evaluate((el) => el.contains(document.activeElement))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(prompt).toBeHidden()

    await page.goto('/growth')
    await page.getByTestId('growth-guest-keep').getByRole('button', { name: 'Create free account' }).click()
    await expect(page.getByRole('dialog', { name: 'Create a free account to see every growth number.' })).toBeVisible()
    await shot(page, 'prompt-growth-375')
    await page.getByRole('button', { name: 'Not now' }).click()
    await context.close()
  })
})

// ------------------------------------------------------------------------------------------------ the import

test.describe('a guest card becomes an athlete', () => {
  test.skip(!hasSeed(), 'needs the local backend with the dev seed')

  const accounts = [
    { email: `g6c4-${hex()}@bss-seed.test`, password: strong('Ga'), created: false },
    { email: `g6c4-${hex()}@bss-seed.test`, password: strong('Gb'), created: false },
  ]

  test.afterAll(async ({ playwright }) => {
    // Never leave a throwaway behind, whatever failed.
    const request = await playwright.request.newContext()
    for (const a of accounts) {
      const signedIn = await request.post(`${API}/api/v1/identity/signIn`, { data: { email: a.email, password: a.password } })
      if (signedIn.ok()) {
        const deleted = await request.post(`${API}/api/v1/identity/deleteAccount`, { data: { password: a.password } })
        a.created = !deleted.ok()
        await request.post(`${API}/api/v1/identity/signOut`, { data: {} })
      }
    }
    await request.dispose()
  })

  async function createAccount(page: Page, account: { email: string; password: string }) {
    await page.getByLabel('Email').fill(account.email)
    await page.getByLabel('Password', { exact: true }).fill(account.password)
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Create free account' }).click()
  }

  const post = (request: APIRequestContext, path: string, data: object = {}) => request.post(`${API}/api/v1/${path}`, { data })

  async function signedInContext(browser: Browser, account: { email: string; password: string }, viewport = DESK) {
    const context = await browser.newContext({ viewport })
    const response = await post(context.request, 'identity/signIn', { email: account.email, password: account.password })
    expect(response.ok(), 'throwaway sign-in').toBe(true)
    await routeApiToLocalhost(context)
    return context
  }

  test('desktop: stamp Mia, "Add another child", create an account, "Name your first athlete" prefilled, consent, save: her Scorecard has her 4 values, then Add athlete opens for the second child', async ({ browser }) => {
    const { context, page } = await newGuest(browser, DESK)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await fillMia(page)

    // The card is marked as Mia's athlete BEFORE the values are saved (a retry never makes a second athlete), and still
    // holds every value then; it is cleared only afterwards.
    const atSave: Array<{ importedAthleteId: string | null; heights: string | undefined; body: { athleteId: string; values: Array<{ measure: string; value: string | null; measuredOn: string }> } }> = []
    await page.route('**/api/v1/athletes/saveAthleteValues', async (route) => {
      const state = await page.evaluate(() => JSON.parse(localStorage.getItem('bss.guestCard.v1') as string).state)
      atSave.push({ importedAthleteId: state.importedAthleteId, heights: state.values.height?.value, body: route.request().postDataJSON() })
      await route.fallback()
    })
    const created: string[] = []
    await page.route('**/api/v1/athletes/createAthlete', async (route) => { created.push(route.request().postData() ?? ''); await route.fallback() })

    await page.getByRole('button', { name: 'Add another child' }).first().click()
    await page.getByRole('dialog', { name: 'Create a free account to add another child.' }).getByRole('button', { name: 'Create free account' }).click()
    await expect(page).toHaveURL(/\/sign-up\?next=%2Ffamily&intent=add-athlete$/)
    await expect(page.getByTestId('saved-card')).toContainText('Your card is saved for Mia.')
    await expect(page.getByText('4 boxes filled: Height, Weight, Wing span, Long jump.')).toBeVisible()
    await shot(page, 'sign-up-with-card-1440')

    accounts[0].created = true
    await createAccount(page, accounts[0])
    await expect(page).toHaveURL(/\/family$/, { timeout: 25_000 })
    await expect(page.getByRole('heading', { level: 1, name: 'Name your first athlete' })).toBeVisible()
    const form = page.getByRole('form', { name: 'Name your first athlete' }).or(page.locator('form[data-mode="add"]'))
    await expect(form.getByRole('textbox', { name: 'Name' })).toHaveValue('Mia')
    await expect(form.getByRole('combobox', { name: 'Birth month' })).toHaveValue('3')
    await expect(form.getByRole('combobox', { name: 'Birth year' })).toHaveValue(String(new Date().getFullYear() - 11))
    await expect(form.getByRole('button', { name: 'Girl' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Save athlete' })).toBeDisabled()
    await expect(page.getByTestId('card-comes-note')).toContainText('Mia’s 4 boxes come with her: Height, Weight, Wing span, Long jump.')
    await shot(page, 'first-athlete-prefilled-1440', true)

    await form.getByRole('checkbox', { name: /parent or guardian/ }).check()
    await page.getByRole('button', { name: 'Save athlete' }).click()

    const toast = page.getByText('Mia’s card is saved')
    await expect(toast).toBeVisible({ timeout: 20_000 })
    await expect(page.getByText('4 boxes are on her scorecard.')).toBeVisible()
    await shot(page, 'import-toast-1440')
    // intent=add-athlete: Add athlete opens for the second child, empty.
    const add = page.getByRole('dialog', { name: /Add athlete/ })
    await expect(add).toBeVisible()
    await expect(add.getByRole('textbox', { name: 'Name' })).toHaveValue('')
    await shot(page, 'second-child-dialog-1440')
    await page.keyboard.press('Escape')

    expect(created).toHaveLength(1)
    expect(atSave).toHaveLength(1)
    expect(atSave[0].importedAthleteId).toBe(atSave[0].body.athleteId)
    expect(atSave[0].heights).toBe('148')
    expect(atSave[0].body.values.map((v) => v.measure)).toEqual(['height', 'weight', 'wing_span', 'long_jump'])
    expect(atSave[0].body.values.every((v) => /^\d{4}-\d{2}-\d{2}$/.test(v.measuredOn))).toBe(true)
    // Cleared once saved.
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bss.guestCard.v1') as string).state)).toMatchObject({ name: null, values: {}, importedAthleteId: null })

    // The server has Mia with her four values (and age and gender from her profile).
    const list = await (await post(context.request, 'athletes/getAthletes')).json() as { athletes: Array<{ athlete: { id: string; name: string } }> }
    expect(list.athletes.map((a) => a.athlete.name)).toEqual(['Mia'])
    const values = await (await post(context.request, 'athletes/getAthleteValues', { athleteId: list.athletes[0].athlete.id, includeHistory: false })).json() as { latest: Array<{ measure: string; value: string; source: string }> }
    const byMeasure = Object.fromEntries(values.latest.map((v) => [v.measure, v]))
    expect(byMeasure.height.value).toBe('148')
    expect(byMeasure.weight.value).toBe('38')
    expect(byMeasure.wing_span.value).toBe('151')
    expect(byMeasure.long_jump.value).toBe('162')
    expect(byMeasure.gender.value).toBe('Female')

    await page.goto('/scorecard')
    await expect(page.getByRole('heading', { level: 1, name: 'Mia’s tryout scorecard' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Height.*148/ })).toBeVisible()
    await shot(page, 'mia-scorecard-after-import-1440', true)
    expect(errors).toEqual([])
    await context.close()
  })

  test('phone: a Growth sample, create an account, the first athlete (steps), consent: /growth shows Mia\'s projected height', async ({ browser }) => {
    const { context, page } = await newGuest(browser, PHONE)
    await page.goto('/scorecard')
    await startCard(page)
    await stamp(page, 'Mia', 'Height', '148')
    await page.goto('/growth')
    await expect(page.getByTestId('growth-height-at-18')).toContainText('about')
    await page.getByTestId('growth-guest-keep').getByRole('button', { name: 'Create free account' }).click()
    await page.getByRole('dialog', { name: 'Create a free account to see every growth number.' }).getByRole('button', { name: 'Create free account' }).click()
    await expect(page).toHaveURL(/\/sign-up\?next=%2Fgrowth&intent=growth$/)
    await noSideways(page)
    await shot(page, 'sign-up-with-card-375', true)

    accounts[1].created = true
    await createAccount(page, accounts[1])
    await expect(page).toHaveURL(/\/family$/, { timeout: 25_000 })
    await expect(page.getByRole('heading', { level: 1, name: 'Name your first athlete' })).toBeVisible()
    await noSideways(page)
    await shot(page, 'first-athlete-prefilled-375', true)
    // The phone form goes in steps; the card's answers fill the first one.
    await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue('Mia')
    await expect(page.getByTestId('card-comes-note')).toContainText('Mia’s 1 box comes with her: Height.')
    await page.getByRole('button', { name: 'Next: plays and colour' }).click()
    await page.getByRole('button', { name: 'Next: consent' }).click()
    await page.getByRole('checkbox', { name: /parent or guardian/ }).check()
    await page.getByRole('button', { name: 'Save athlete' }).click()

    await expect(page).toHaveURL(/\/growth$/, { timeout: 25_000 })
    await expect(page.getByText('Mia’s card is saved')).toBeVisible()
    await expect(page.getByTestId('growth-height-at-18')).toContainText('about')
    await expect(page.getByTestId('growth-height-at-18').getByText('Estimate')).toBeVisible()
    await noSideways(page)
    await shot(page, 'growth-after-import-375')
    await context.close()
  })

  test('signed in with an athlete already, plus a new guest card: the dialog; a failed save shows the banner, Retry saves, one new athlete', async ({ browser }) => {
    const context = await signedInContext(browser, accounts[0])
    await context.addInitScript(() => {
      if (localStorage.getItem('zoe-set')) return
      localStorage.setItem('zoe-set', '1')
      const year = new Date().getFullYear() - 9
      localStorage.setItem('bss.guestCard.v1', JSON.stringify({
        version: 1,
        state: {
          version: 1, name: 'Zoe', birthYear: year, birthMonth: 5, gender: 'Female', welcomeSeen: true, importedAthleteId: null,
          createdAt: '2026-12-06T10:00:00.000Z', updatedAt: '2026-12-06T10:00:00.000Z',
          values: { height: { value: '131', measuredOn: '2026-12-06' }, weight: { value: '28', measuredOn: '2026-12-06' } },
        },
      }))
    })
    const page = await context.newPage()
    let failures = 1
    let saves = 0
    let creates = 0
    await page.route('**/api/v1/athletes/saveAthleteValues', async (route) => {
      saves += 1
      if (failures > 0) { failures -= 1; await route.fulfill({ status: 500, body: '' }); return }
      await route.fallback()
    })
    await page.route('**/api/v1/athletes/createAthlete', async (route) => { creates += 1; await route.fallback() })
    await page.goto('/scorecard')
    const dialog = page.getByRole('dialog', { name: 'Save Zoe’s card?' })
    await expect(dialog).toBeVisible({ timeout: 20_000 })
    await expect(dialog.getByText('You filled a card for Zoe on this device. Save it as a new athlete?')).toBeVisible()
    await expect(dialog.getByText(/2 boxes: Height, Weight\. You’ll confirm her name, birth month and the consent line first\./)).toBeVisible()
    await shot(page, 'import-existing-dialog-1440')
    for (const name of ['Save as new athlete', 'Discard card', 'Decide later', 'Close']) await expectHit(dialog.getByRole(name === 'Close' ? 'button' : 'button', { name }), name)
    await dialog.getByRole('button', { name: 'Save as new athlete' }).click()

    const add = page.getByRole('dialog', { name: /Add athlete/ })
    await expect(add).toBeVisible()
    await expect(add.getByRole('textbox', { name: 'Name' })).toHaveValue('Zoe')
    await add.getByRole('checkbox', { name: /parent or guardian/ }).check()
    await add.getByRole('button', { name: 'Save athlete' }).click()

    const banner = page.getByTestId('import-failed')
    await expect(banner).toBeVisible({ timeout: 20_000 })
    await expect(banner).toContainText('Couldn’t save Zoe’s card.')
    await shot(page, 'import-failed-banner-1440')
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bss.guestCard.v1') as string).state.values.height.value)).toBe('131')
    await banner.getByRole('button', { name: 'Retry' }).click()
    await expect(page.getByText('Zoe’s card is saved')).toBeVisible({ timeout: 20_000 })
    await expect(banner).toBeHidden()
    expect(creates).toBe(1)
    expect(saves).toBe(2)

    const list = await (await post(context.request, 'athletes/getAthletes')).json() as { athletes: Array<{ athlete: { name: string } }> }
    expect(list.athletes.map((a) => a.athlete.name).sort()).toEqual(['Mia', 'Zoe'])
    await context.close()
  })

  test('the throwaway accounts are deleted', async ({ playwright }) => {
    const request = await playwright.request.newContext()
    for (const a of accounts) {
      const signedIn = await request.post(`${API}/api/v1/identity/signIn`, { data: { email: a.email, password: a.password } })
      expect(signedIn.ok(), 'throwaway sign-in').toBe(true)
      const deleted = await request.post(`${API}/api/v1/identity/deleteAccount`, { data: { password: a.password } })
      expect(deleted.ok(), 'deleteAccount').toBe(true)
      a.created = false
      await request.post(`${API}/api/v1/identity/signOut`, { data: {} })
      const again = await request.post(`${API}/api/v1/identity/signIn`, { data: { email: a.email, password: a.password } })
      expect(again.ok(), 'the account is gone').toBe(false)
    }
    await request.dispose()
  })
})
