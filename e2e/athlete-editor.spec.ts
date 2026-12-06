import { type APIRequestContext, type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test'

import { API, command, hasSeed, reseed, type SeedAccount, signIn, useLocalApi } from './seed'
import { sidewaysScroll } from './support/mockAccount'

// G4-C3, the athlete editor, in a real browser against the local API. These tests ADD, EDIT and DELETE athletes, so
// the file reseeds before it starts and again when it ends. Writes happen as the second seed parent (new.parent,
// no athletes after a reseed); the seed parent (Dana) is only read (Edit Mia, then Cancel), because another agent
// signs in as Dana at the same time. ATHLETE_SHOTS=<folder> also saves the screenshots for the design check.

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

async function shot(target: Page | Locator, name: string, fullPage = false) {
  const dir = process.env.ATHLETE_SHOTS
  if (!dir) return
  // Wait for the dialog's fade and any scroll to finish, so the picture shows the settled state.
  const page = 'goto' in target ? target : target.page()
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'))
  await page.waitForTimeout(150)
  if ('goto' in target) await target.screenshot({ path: `${dir}/${name}.png`, fullPage })
  else await target.screenshot({ path: `${dir}/${name}.png` })
}

/** The hit area of a control: its box, or its ::before layer when that is larger (.vh-hit, the checkbox). */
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

type AthleteRow = { id: string; name: string; birthYear: number; birthMonth: number; gender: string; colour: string; plays: { sport: string; position: string | null }[] }

/** The signed-in parent's athletes, straight from GetAthletes. */
async function athletes(context: BrowserContext): Promise<AthleteRow[]> {
  const response = await command(context.request, 'athletes/getAthletes', {})
  expect(response.ok()).toBe(true)
  const body = await response.json() as { athletes: { athlete: AthleteRow }[] }
  return body.athletes.map((a) => a.athlete)
}

/** Removes every athlete of the signed-in parent (new.parent only). */
async function clearAthletes(context: BrowserContext) {
  for (const a of await athletes(context)) {
    await command(context.request, 'athletes/deleteAthlete', { athleteId: a.id, cancelOpenCombineDay: true })
  }
}

const dialog = (page: Page, name: string | RegExp = /^Add athlete$|^Edit /) => page.getByRole('dialog', { name })
const saveButton = (page: Page, name = 'Save athlete') => page.getByRole('button', { name, exact: true })

/** The Family page (G4-C5), where Add athlete and each card's Edit live (C3's /dev/athletes until C5). */
async function openFamily(page: Page, size = DESK) {
  await page.setViewportSize(size)
  await page.goto('/family')
  await expect(page.getByRole('heading', { level: 1, name: /^Name your first athlete$|^My athletes$|’s profile$/ })).toBeVisible()
}

async function fill(page: Page, v: { name: string; month: string; year: string; gender: 'Girl' | 'Boy' }, consent = true) {
  const d = dialog(page)
  await d.getByRole('textbox', { name: 'Name' }).fill(v.name)
  await d.getByRole('combobox', { name: 'Birth month' }).selectOption({ label: v.month })
  await d.getByRole('combobox', { name: 'Birth year' }).selectOption(v.year)
  await d.getByRole('button', { name: v.gender, exact: true }).click()
  if (consent) await d.getByRole('checkbox', { name: /parent or guardian/ }).check()
}

async function addSport(page: Page, search: string, option: string | RegExp, scope?: Locator) {
  const d = scope ?? dialog(page)
  await d.getByRole('button', { name: 'Add a sport' }).click()
  await d.getByRole('searchbox', { name: 'Find a sport' }).fill(search)
  await d.getByRole('list', { name: 'Sports to add' }).getByRole('button', { name: option }).first().click()
}

async function closeToasts(page: Page) {
  const close = page.getByRole('status').getByRole('button', { name: 'Close' })
  await close.first().waitFor({ timeout: 2500 }).then(() => close.first().click(), () => undefined)
}

test.describe('second seed parent (new.parent): add, edit, delete through the real API', () => {
  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signInRetry(context.request, 'NEW_PARENT')
    await clearAthletes(context)
  })

  test('1440, C4: “Name your first athlete” → fill (the card preview follows live) → save Noah → his scorecard with Event S stamped, 6 and Boy; edit his colour; delete him → back to the first-athlete page', async ({ page, context }) => {
    await openFamily(page)
    await expect(page.getByRole('heading', { level: 1, name: 'Name your first athlete' })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const form = page.getByRole('form', { name: 'Your first athlete' })
    const preview = form.getByTestId('athlete-card-preview')
    const card = preview.getByRole('img').first()
    await expect(saveButton(page)).toBeDisabled()
    await expect(card).toHaveAccessibleName('Your athlete. Age and gender appear here. No patches yet. Sharpness 0 of 100. No sports yet.')
    // No colour taken yet: the first is preselected.
    await expect(preview.getByRole('group', { name: 'Colour' }).getByRole('button', { name: 'Blue' })).toHaveAttribute('aria-pressed', 'true')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-1440-first-empty')

    // The preview follows the fields; the points are the server's (B2 `points` of age + gender).
    const measures = await (await command(context.request, 'core/getAvailableMeasures', { includeFacility: true })).json() as { name: string; points: number }[]
    const points = measures.filter((m) => m.name === 'age' || m.name === 'gender').reduce((sum, m) => sum + m.points, 0)
    await form.getByRole('textbox', { name: 'Name' }).fill('Noah')
    await expect(card).toContainText('Noah')
    await form.getByRole('combobox', { name: 'Birth month' }).selectOption({ label: 'March' })
    await form.getByRole('combobox', { name: 'Birth year' }).selectOption('2020')
    await expect(card).toContainText('6 · born March 2020')
    await form.getByRole('button', { name: 'Boy', exact: true }).click()
    await expect(card).toContainText('6 · Boy · born March 2020')
    await expect(card).toContainText(`${points}/100`)
    await expect(preview).toContainText(`Age and gender are worth ${points} of the 100 sharpness points, and the S patch is earned.`)
    await addSport(page, 'so', 'Soccer', form)
    await expect(card).toContainText('Plays soccer')
    await preview.getByRole('group', { name: 'Colour' }).getByRole('button', { name: 'Purple' }).click()
    await expect(preview).toHaveAttribute('style', /--kc: var\(--athlete-purple\)/)
    await expect(saveButton(page)).toBeDisabled()
    await form.getByRole('checkbox', { name: /parent or guardian/ }).check()
    await expect(card).toHaveAccessibleName(`Noah. 6 · Boy · born March 2020. Patches earned: S. Sharpness ${points} of 100. Plays soccer.`)
    await shot(page, 'app-1440-first-noah')
    await saveButton(page).click()

    await expect(page).toHaveURL(/\/scorecard$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Noah’s tryout scorecard' })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Age, 6, from Noah’s profile' })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Gender, Boy, from Noah’s profile' })).toBeVisible()
    await expect(page.getByRole('img', { name: 'Letter patch S, earned' }).first()).toBeVisible()
    const [noah] = await athletes(context)
    expect(noah).toMatchObject({ name: 'Noah', birthYear: 2020, birthMonth: 3, gender: 'Male', colour: 'purple', plays: [{ sport: 'soccer', position: null }] })
    await shot(page, 'app-1440-noah-scorecard')
    await closeToasts(page)

    // Edit his colour (from his Profile card), then delete him: back to the first-athlete page.
    await page.goto('/family')
    await page.getByRole('button', { name: 'Edit Noah' }).click()
    const e = dialog(page, 'Edit Noah')
    await expect(e.getByTestId('athlete-card-preview')).toContainText('Noah’s card')
    await expect(e.getByTestId('athlete-card-preview')).toContainText('re-ranks all 33 sports')
    await e.getByRole('group', { name: 'Colour' }).getByRole('button', { name: 'Teal' }).click()
    await saveButton(page, 'Save changes').click()
    await expect(e).toBeHidden()
    expect((await athletes(context))[0]).toMatchObject({ name: 'Noah', colour: 'teal' })
    await page.getByRole('button', { name: 'Edit Noah' }).click()
    const section = dialog(page, 'Edit Noah').getByRole('region', { name: 'Delete Noah’s card' })
    await section.getByRole('button', { name: 'Delete Noah’s card' }).click()
    await section.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Name your first athlete' })).toBeVisible()
    await expect(page.getByText('Noah’s card was deleted.')).toBeVisible()
    expect(await athletes(context)).toHaveLength(0)
  })

  test('375, C4: the first-athlete page is the three steps (no dialog); saving lands on the scorecard; no sideways scroll; 44 px step buttons', async ({ page, context }) => {
    await openFamily(page, PHONE)
    const form = page.getByRole('form', { name: 'Your first athlete' })
    await expect(form.getByRole('list', { name: 'Steps' })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-375-first-empty', true)
    await form.getByRole('textbox', { name: 'Name' }).fill('Noah')
    await form.getByRole('combobox', { name: 'Birth month' }).selectOption({ label: 'March' })
    await form.getByRole('combobox', { name: 'Birth year' }).selectOption('2020')
    await form.getByRole('button', { name: 'Boy', exact: true }).click()
    await expect(form.getByTestId('athlete-mini-card')).toContainText('6 · Boy')
    const next = form.getByRole('button', { name: 'Next: plays and colour' })
    await expectHitArea(next, 'Next: plays and colour')
    await next.click()
    await expectHitArea(form.getByRole('button', { name: 'Back' }), 'Back')
    await form.getByRole('button', { name: 'Next: consent' }).click()
    await form.getByRole('checkbox', { name: /parent or guardian/ }).check()
    await expectHitArea(form.getByRole('button', { name: 'Save athlete' }), 'Save athlete')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await form.getByRole('button', { name: 'Save athlete' }).click()
    await expect(page).toHaveURL(/\/scorecard$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Noah’s tryout scorecard' })).toBeVisible()
    expect(await athletes(context)).toMatchObject([{ name: 'Noah', birthYear: 2020, birthMonth: 3, gender: 'Male', colour: 'blue' }])
  })

  test('1440: Add athlete over the Profile: the dialog with the live card beside the form, colours of others taken', async ({ page, context }) => {
    await command(context.request, 'athletes/createAthlete', { name: 'Sam', birthYear: 2016, birthMonth: 5, gender: 'Male', colour: 'blue', plays: [], consentVersion: 'placeholder' })
    await openFamily(page)
    await page.getByRole('button', { name: 'Add athlete', exact: true }).click()
    const d = dialog(page, 'Add athlete')
    await expect(d).toBeVisible()
    await expect(saveButton(page)).toBeDisabled()
    const preview = d.getByTestId('athlete-card-preview')
    await expect(preview.getByRole('group', { name: 'Colour' }).getByRole('img', { name: 'Blue, taken by Sam' })).toHaveText('S')
    await expect(preview.getByRole('group', { name: 'Colour' }).getByRole('button', { name: 'Red' })).toHaveAttribute('aria-pressed', 'true')
    await shot(page, 'app-1440-add-empty')
    await fill(page, { name: 'Noah', month: 'March', year: '2020', gender: 'Boy' })
    await expect(d.getByText('Age 6 today. Fills the Age box in Event S.')).toBeVisible()
    await d.getByRole('button', { name: 'Add a sport' }).click()
    await expect(d.getByRole('list', { name: 'Sports to add' }).getByRole('button')).toHaveCount(33)
    await d.getByRole('searchbox', { name: 'Find a sport' }).fill('so')
    await shot(page, 'app-1440-plays-picker')
    await d.getByRole('list', { name: 'Sports to add' }).getByRole('button', { name: 'Soccer' }).click()
    await expect(d.getByText('no positions in this sport')).toBeVisible()
    await preview.getByRole('group', { name: 'Colour' }).getByRole('button', { name: 'Purple' }).click()
    await expect(preview).toContainText('Plays soccer')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-1440-add-noah')
    await saveButton(page).click()
    await expect(page).toHaveURL(/\/scorecard$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Noah’s tryout scorecard' })).toBeVisible()
    expect((await athletes(context)).map((a) => a.name)).toEqual(['Sam', 'Noah'])
  })

  test('1440: edit name, birth date, plays (with a position) and colour; the server stores catalogue keys', async ({ page, context }) => {
    const created = await command(context.request, 'athletes/createAthlete', {
      name: 'Noah', birthYear: 2020, birthMonth: 3, gender: 'Male', colour: 'purple', plays: [{ sport: 'soccer', position: null }], consentVersion: 'placeholder',
    })
    expect(created.ok()).toBe(true)
    await openFamily(page)
    await page.getByRole('button', { name: 'Edit Noah' }).click()
    const d = dialog(page, 'Edit Noah')
    await expect(d).toBeVisible()
    await expect(d.getByText(/^Consent given on \d+ \w{3} \d{4}\.$/)).toBeVisible()
    // C4: the re-rank sentence sits in the preview note, beside Noah's card.
    await expect(d.getByText('Age 6 today. Fills the Age box in Event S.')).toBeVisible()
    await expect(d.getByTestId('athlete-card-preview')).toContainText('Changing the birth date or gender re-ranks all 33 sports.')

    await d.getByRole('textbox', { name: 'Name' }).fill('Nolan')
    await d.getByRole('combobox', { name: 'Birth month' }).selectOption({ label: 'April' })
    await d.getByRole('combobox', { name: 'Birth year' }).selectOption('2019')
    await expect(d.getByText('Age 7 today. Fills the Age box in Event S.')).toBeVisible()
    await expect(d.getByTestId('athlete-card-preview').getByRole('img').first()).toContainText('7 · Boy · born April 2019')
    await d.getByRole('button', { name: 'Remove Soccer' }).click()
    await addSport(page, 'setter', 'Setter (Volleyball)')
    await expect(d.getByRole('combobox', { name: 'Volleyball position' })).toHaveValue('volleyball_setter')
    await addSport(page, 'foot', /^Football/)
    await d.getByRole('combobox', { name: 'Football position' }).selectOption({ label: 'Quarterback' })
    await d.getByRole('group', { name: 'Colour' }).getByRole('button', { name: 'Teal' }).click()
    await saveButton(page, 'Save changes').click()
    await expect(d).toBeHidden()

    const [nolan] = await athletes(context)
    expect(nolan).toMatchObject({
      name: 'Nolan', birthYear: 2019, birthMonth: 4, gender: 'Male', colour: 'teal',
      plays: [{ sport: 'volleyball', position: 'volleyball_setter' }, { sport: 'football', position: 'football_quarterback' }],
    })
    await expect(page.getByRole('heading', { level: 1, name: 'Nolan’s profile' })).toBeVisible()
    await page.goto('/scorecard')
    await expect(page.getByRole('group', { name: 'Age, 7, from Nolan’s profile' })).toBeVisible()
  })

  test('the server’s refusals show at the top of the form (real API answers)', async ({ page, context }) => {
    // One athlete already, so Add athlete opens the dialog (the first-athlete page has its own test).
    await command(context.request, 'athletes/createAthlete', { name: 'Sam', birthYear: 2016, birthMonth: 5, gender: 'Male', colour: 'blue', plays: [], consentVersion: 'placeholder' })
    await openFamily(page)
    const alert = () => dialog(page).getByRole('alert').first()

    // Half-year age outside the formulas' range: January 2022 is 4 years 11 months today → 4.5 → refused.
    await page.getByRole('button', { name: 'Add athlete', exact: true }).click()
    await fill(page, { name: 'Tiny', month: 'January', year: '2022', gender: 'Girl' })
    await saveButton(page).click()
    await expect(alert()).toHaveText('The rankings cover ages 5 to 18. Check the birth month and year.')
    await shot(page, 'app-1440-error-age')
    // Too old: 2001 → 25.
    await dialog(page).getByRole('combobox', { name: 'Birth year' }).selectOption('2001')
    await saveButton(page).click()
    await expect(alert()).toHaveText('The rankings cover ages 5 to 18. Check the birth month and year.')

    // The rest can't be sent from the form (it checks them first), so the request is changed on its way to the real
    // server, and the server's own answer is shown.
    const cases: { name: string; change: (b: Record<string, unknown>) => Record<string, unknown>; message: string }[] = [
      { name: 'unknown sport', change: (b) => ({ ...b, plays: [{ sport: 'quidditch', position: null }] }), message: 'Quidditch isn’t one of the sports we rank. Remove it and add the sport from the list.' },
      { name: 'unknown position', change: (b) => ({ ...b, plays: [{ sport: 'volleyball', position: 'setter' }] }), message: 'Setter isn’t a position in Volleyball. Pick one from the list.' },
      { name: 'plays shape: six sports', change: (b) => ({ ...b, plays: ['soccer', 'tennis', 'golf', 'rowing', 'diving', 'archery'].map((sport) => ({ sport, position: null })) }), message: 'Plays holds up to five sports, each once. Check the list.' },
      { name: 'plays shape: repeated', change: (b) => ({ ...b, plays: [{ sport: 'soccer', position: null }, { sport: 'soccer', position: null }] }), message: 'Plays holds up to five sports, each once. Check the list.' },
      { name: 'consent missing', change: (b) => { const rest = { ...b }; delete rest.consentVersion; return rest }, message: 'Tick the consent box to add an athlete.' },
      { name: 'birth month in the future', change: (b) => ({ ...b, birthYear: new Date().getFullYear() + 1, birthMonth: 1 }), message: 'That birth month hasn’t come yet. Check the month and year.' },
      { name: 'name too long', change: (b) => ({ ...b, name: 'N'.repeat(41) }), message: 'A name needs 1 to 40 characters.' },
    ]
    await dialog(page).getByRole('combobox', { name: 'Birth year' }).selectOption('2015')
    for (const c of cases) {
      await page.route('**/api/v1/athletes/createAthlete', (route) => {
        if (route.request().method() !== 'POST') return route.fallback()
        const body = JSON.parse(route.request().postData() ?? '{}') as Record<string, unknown>
        return route.fallback({ postData: JSON.stringify(c.change(body)) })
      })
      const answer = page.waitForResponse('**/api/v1/athletes/createAthlete')
      await saveButton(page).click()
      expect((await answer).status(), c.name).toBe(400)
      await expect(alert(), c.name).toHaveText(c.message)
      if (c.name === 'unknown position') await shot(page, 'app-1440-error-position')
      await page.unroute('**/api/v1/athletes/createAthlete')
    }
    expect((await athletes(context)).map((a) => a.name)).toEqual(['Sam'])

    // Unknown position on an edit too (UpdateAthlete).
    await dialog(page).getByRole('button', { name: 'Cancel' }).click()
    await command(context.request, 'athletes/createAthlete', { name: 'Noah', birthYear: 2020, birthMonth: 3, gender: 'Male', colour: 'purple', plays: [], consentVersion: 'placeholder' })
    await page.reload()
    await page.getByRole('button', { name: 'Edit Noah' }).click()
    await page.route('**/api/v1/athletes/updateAthlete', (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      const body = JSON.parse(route.request().postData() ?? '{}') as Record<string, unknown>
      return route.fallback({ postData: JSON.stringify({ ...body, plays: [{ sport: 'soccer', position: 'goalkeeper' }] }) })
    })
    await saveButton(page, 'Save changes').click()
    await expect(alert()).toHaveText('Goalkeeper isn’t a position in Soccer. Pick one from the list.')
    await page.unroute('**/api/v1/athletes/updateAthlete')
  })

  test('delete with confirm: the selection moves to the first athlete with only the deletion toast; the last one → /family', async ({ page, context }) => {
    for (const [name, colour] of [['Sam', 'blue'], ['Noah', 'purple']]) {
      const r = await command(context.request, 'athletes/createAthlete', { name, birthYear: 2020, birthMonth: 3, gender: 'Male', colour, plays: [], consentVersion: 'placeholder' })
      expect(r.ok()).toBe(true)
    }
    await openFamily(page)
    await page.getByRole('button', { name: 'Edit Noah' }).click()
    const d = dialog(page, 'Edit Noah')
    const section = d.getByRole('region', { name: 'Delete Noah’s card' })
    await expect(section).toContainText('Removes his scorecard, standings and growth history for good.')
    await section.getByRole('button', { name: 'Delete Noah’s card' }).click()
    await expect(section.getByRole('group', { name: 'Delete Noah’s card for good?' })).toBeVisible()
    await expect(section.getByRole('button', { name: 'Delete', exact: true })).toBeFocused()
    await shot(page, 'app-1440-delete-confirm')
    await section.getByRole('button', { name: 'Delete', exact: true }).click()

    await expect(d).toBeHidden()
    await expect(page.getByText('Noah’s card was deleted.')).toBeVisible()
    await expect(page.getByText(/^Now showing/)).toHaveCount(0)
    await shot(page, 'app-1440-deleted-toast')
    expect((await athletes(context)).map((a) => a.name)).toEqual(['Sam'])
    await page.goto('/scorecard')
    await expect(page.getByRole('heading', { level: 1, name: 'Sam’s tryout scorecard' })).toBeVisible()

    await page.goto('/family')
    await page.getByRole('button', { name: 'Edit Sam' }).click()
    await page.getByRole('button', { name: 'Delete Sam’s card' }).click()
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(page).toHaveURL(/\/family$/)
    await expect(page.getByText('Sam’s card was deleted.')).toBeVisible()
    expect(await athletes(context)).toHaveLength(0)
  })

  test('a Combine Day request made since the page loaded: the warning shows and Delete asks again (answer mocked: G5 is not built)', async ({ page, context }) => {
    await command(context.request, 'athletes/createAthlete', { name: 'Noah', birthYear: 2020, birthMonth: 3, gender: 'Male', colour: 'purple', plays: [], consentVersion: 'placeholder' })
    await openFamily(page)
    const sent: unknown[] = []
    await page.route('**/api/v1/athletes/deleteAthlete', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      sent.push(JSON.parse(route.request().postData() ?? '{}'))
      if (sent.length === 1) {
        await route.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': new URL(page.url()).origin, 'access-control-allow-credentials': 'true' },
          body: JSON.stringify({ errorCode: 'CombineDayOpen', code: 'CombineDayOpen', errorMessage: 'The athlete can’t be deleted yet.', errorData: { requestedOn: '2026-12-05' } }) })
      } else {
        await route.fallback()
      }
    })
    await page.getByRole('button', { name: 'Edit Noah' }).click()
    const section = dialog(page, 'Edit Noah').getByRole('region', { name: 'Delete Noah’s card' })
    await section.getByRole('button', { name: 'Delete Noah’s card' }).click()
    await section.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(section.getByRole('alert')).toHaveText('Noah has a Combine Day request (5 Dec). Deleting his card cancels the request.')
    expect(await athletes(context)).toHaveLength(1)
    await shot(page, 'app-1440-delete-combine-day')
    await section.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(dialog(page)).toBeHidden()
    expect(sent).toEqual([{ athleteId: expect.any(String), cancelOpenCombineDay: false }, { athleteId: expect.any(String), cancelOpenCombineDay: true }])
    expect(await athletes(context)).toHaveLength(0)
  })

  test('keyboard: the fields in order (form, then the card’s colours), Escape closes and focus returns to Add athlete', async ({ page, context }) => {
    await command(context.request, 'athletes/createAthlete', { name: 'Sam', birthYear: 2016, birthMonth: 5, gender: 'Male', colour: 'blue', plays: [], consentVersion: 'placeholder' })
    await openFamily(page)
    const opener = page.getByRole('button', { name: 'Add athlete', exact: true })
    await opener.focus()
    await page.keyboard.press('Enter')
    const d = dialog(page, 'Add athlete')
    await expect(d).toBeVisible()
    const order: string[] = []
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab')
      order.push(await page.evaluate(() => {
        const el = document.activeElement as HTMLElement
        return el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.tagName
      }))
    }
    // Blue is Sam's (not focusable); the first free colour, red, is picked.
    expect(order.slice(0, 15)).toEqual(['Close', '', 'Birth month', 'Birth year', 'Girl', 'Boy', 'Add a sport', '', 'Terms', 'Privacy notice', 'Red', 'Green', 'Purple', 'Orange', 'Teal'])
    await page.keyboard.press('Escape')
    await expect(d).toBeHidden()
    await expect(opener).toBeFocused()
  })

  test('375, C4: Add athlete as three steps under a mini card: Next off until valid, Back keeps values, no sideways scroll, 44 px hit areas', async ({ page, context }) => {
    await command(context.request, 'athletes/createAthlete', { name: 'Sam', birthYear: 2016, birthMonth: 5, gender: 'Male', colour: 'blue', plays: [], consentVersion: 'placeholder' })
    await openFamily(page, PHONE)
    await page.getByRole('button', { name: 'Add athlete', exact: true }).click()
    const d = dialog(page, 'Add athlete')
    await expect(d).toBeVisible()
    const mini = d.getByTestId('athlete-mini-card')
    const next = d.getByRole('button', { name: 'Next: plays and colour' })
    await expect(d.getByRole('button', { name: 'Cancel' })).toBeInViewport()
    await expect(d.getByRole('list', { name: 'Steps' })).toBeVisible()
    await expect(mini).toContainText('Your athlete')
    await expect(d.getByText('A first name or a nickname. It shows on the cards and never in a web address.')).toBeVisible()
    await expect(next).toBeDisabled()
    await expect(next).toBeInViewport()
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-375-step1-empty')
    await fill(page, { name: 'Noah', month: 'March', year: '2020', gender: 'Boy' }, false)
    await expect(mini).toContainText('Noah')
    await expect(mini).toContainText('6 · Boy')
    await expect(next).toBeEnabled()
    await d.getByRole('textbox', { name: 'Name' }).blur()
    await shot(page, 'app-375-step1')
    await expectHitArea(next, 'Next: plays and colour')
    await expectHitArea(d.getByRole('button', { name: 'Cancel' }), 'Cancel')
    await expectHitArea(d.getByRole('button', { name: 'Boy', exact: true }), 'Boy')
    await next.click()

    // Step 2: plays and colour; the mini card repaints with the colour.
    await expect(d.getByRole('heading', { name: 'Step 2 of 3: Plays and colour' })).toBeFocused()
    await addSport(page, 'volley', 'Volleyball')
    await addSport(page, 'soc', 'Soccer')
    await d.getByRole('group', { name: 'Colour' }).getByRole('button', { name: 'Purple' }).click()
    await expect(mini).toHaveAttribute('style', /--kc: var\(--athlete-purple\)/)
    await d.locator('.af-body').evaluate((el) => el.scrollTo({ top: 0 }))
    await shot(page, 'app-375-step2')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await d.getByRole('button', { name: 'Add a sport' }).click()
    await d.getByRole('searchbox', { name: 'Find a sport' }).fill('f')
    await shot(page, 'app-375-plays-picker')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await d.getByRole('searchbox', { name: 'Find a sport' }).press('Escape')
    await expect(d).toBeVisible()
    await expectHitArea(d.getByRole('button', { name: 'Remove Volleyball' }), 'Remove Volleyball')
    await expectHitArea(d.getByRole('button', { name: 'Remove Soccer' }), 'Remove Soccer')
    await expectHitArea(d.getByRole('button', { name: 'Add a sport' }), 'Add a sport')
    await expectHitArea(d.getByRole('combobox', { name: 'Volleyball position' }).locator('xpath=..'), 'position row')
    for (const b of await d.getByRole('group', { name: 'Colour' }).getByRole('button').all()) await expectHitArea(b, 'swatch')
    await expectHitArea(d.getByRole('button', { name: 'Back' }), 'Back')
    await expectHitArea(d.getByRole('button', { name: 'Next: consent' }), 'Next: consent')

    // Back keeps the values.
    await d.getByRole('button', { name: 'Back' }).click()
    await expect(d.getByRole('textbox', { name: 'Name' })).toHaveValue('Noah')
    await d.getByRole('button', { name: 'Next: plays and colour' }).click()
    await expect(d.getByText('Soccer', { exact: true })).toBeVisible()
    await d.getByRole('button', { name: 'Next: consent' }).click()

    // Step 3: consent, what saving does, Save athlete.
    await expect(d).toContainText('and Noah earns the S patch.')
    await expect(saveButton(page)).toBeDisabled()
    await d.getByRole('checkbox', { name: /parent or guardian/ }).check()
    await expect(saveButton(page)).toBeEnabled()
    await shot(page, 'app-375-step3')
    await expectHitArea(d.getByRole('checkbox', { name: /parent or guardian/ }), 'consent')
    await expectHitArea(saveButton(page), 'Save athlete')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    const created = page.waitForResponse('**/api/v1/athletes/createAthlete')
    await saveButton(page).click()
    expect((await created).ok()).toBe(true)
    await expect(page).toHaveURL(/\/scorecard$/)
    await expect(page.getByRole('group', { name: 'Age, 6, from Noah’s profile' })).toBeVisible()
    await closeToasts(page)

    // Edit, with delete, as a sheet (from the compact card's pencil on Family).
    await page.goto('/family')
    await page.getByRole('button', { name: 'Edit Noah' }).click()
    const e = dialog(page, 'Edit Noah')
    await expect(e.getByRole('button', { name: 'Cancel' })).toBeInViewport()
    await shot(page, 'app-375-edit-top')
    const section = e.getByRole('region', { name: 'Delete Noah’s card' })
    await section.scrollIntoViewIfNeeded()
    await shot(page, 'app-375-edit-delete')
    await section.getByRole('button', { name: 'Delete Noah’s card' }).click()
    await section.getByRole('button', { name: 'Delete', exact: true }).scrollIntoViewIfNeeded()
    await shot(page, 'app-375-delete-confirm')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await expectHitArea(section.getByRole('button', { name: 'Delete', exact: true }), 'Delete')
    await expectHitArea(section.getByRole('button', { name: 'Cancel' }), 'Cancel delete')
    await section.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(page.getByText('Noah’s card was deleted.')).toBeVisible()
    await shot(page, 'app-375-deleted-toast')
  })
})

test.describe('seed parent (Dana), read only: Edit Mia from her scorecard, then Cancel', () => {
  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signInRetry(context.request, 'PARENT')
  })

  async function openMia(page: Page, size: { width: number; height: number }) {
    await page.setViewportSize(size)
    const list = await (await command(page.context().request, 'athletes/getAthletes', {})).json() as { athletes: { athlete: { id: string; name: string } }[] }
    const mia = list.athletes.find((a) => a.athlete.name === 'Mia')
    expect(mia, 'Mia in the seed').toBeTruthy()
    await page.goto(`/scorecard?a=${mia!.athlete.id}`)
    await expect(page.getByRole('heading', { level: 1, name: 'Mia’s tryout scorecard' })).toBeVisible()
    await closeToasts(page)
    return mia!.athlete.id
  }

  test('1440: "Edit profile" opens Edit Mia with August 2015, Girl, volleyball, red; L and A taken; Cancel changes nothing', async ({ page, context }) => {
    const before = (await athletes(context)).find((a) => a.name === 'Mia')
    await openMia(page, DESK)
    const edit = page.getByRole('button', { name: 'Edit profile' })
    await edit.click()
    const d = dialog(page, 'Edit Mia')
    await expect(d).toBeVisible()
    await expect(d.getByRole('textbox', { name: 'Name' })).toHaveValue('Mia')
    await expect(d.getByRole('combobox', { name: 'Birth month' })).toHaveValue('8')
    await expect(d.getByRole('combobox', { name: 'Birth year' })).toHaveValue('2015')
    await expect(d.getByRole('button', { name: 'Girl', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(d.getByText('Volleyball', { exact: true })).toBeVisible()
    const colour = d.getByRole('group', { name: 'Colour' })
    await expect(colour.getByRole('button', { name: 'Red' })).toHaveAttribute('aria-pressed', 'true')
    await expect(colour.getByRole('img', { name: 'Blue, taken by Leo' })).toHaveText('L')
    await expect(colour.getByRole('img', { name: 'Green, taken by Ava' })).toHaveText('A')
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
    await shot(page, 'app-1440-edit-mia')
    await d.locator('.af-body').evaluate((el) => el.scrollTo({ top: el.scrollHeight }))
    await d.getByRole('button', { name: 'Delete Mia’s card' }).click()
    await shot(page, 'app-1440-edit-mia-delete-confirm')
    await d.getByRole('button', { name: 'Cancel' }).first().click() // the confirm's Cancel
    await d.getByRole('button', { name: 'Cancel' }).last().click() // the dialog's
    await expect(d).toBeHidden()
    await expect(edit).toBeFocused()
    expect((await athletes(context)).find((a) => a.name === 'Mia')).toEqual(before)
  })

  test('1440 and 375: the design’s detail with a Combine Day request (GetAthletes answer changed in the browser: G5 is not built)', async ({ page }) => {
    await page.route('**/api/v1/athletes/getAthletes', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      const response = await route.fetch({ url: `${API}/api/v1/athletes/getAthletes` })
      const body = await response.json() as { athletes: { athlete: { name: string }; latest: Record<string, unknown> }[] }
      for (const a of body.athletes) if (a.athlete.name === 'Mia') a.latest.openCombineDayRequestOn = '2026-12-05'
      await route.fulfill({ response, json: body })
    })
    for (const [size, name] of [[DESK, 'app-1440-edit-mia-combine-day'], [PHONE, 'app-375-edit-mia-combine-day']] as const) {
      await openMia(page, size)
      if (size === PHONE) {
        // The phone scorecard has no "Edit profile" line (as drawn); Family's compact card opens the same editor.
        await page.goto('/family')
        await page.getByRole('button', { name: 'Edit Mia' }).click()
      } else {
        await page.getByRole('button', { name: 'Edit profile' }).click()
      }
      const d = dialog(page, 'Edit Mia')
      await expect(d.getByText('Mia has a Combine Day request (5 Dec).')).toBeVisible()
      if (size === PHONE) {
        await shot(page, 'app-375-edit-mia-top')
        expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0)
      }
      await d.getByRole('region', { name: 'Delete Mia’s card' }).scrollIntoViewIfNeeded()
      await shot(page, name)
      await d.getByRole('button', { name: 'Cancel' }).last().click()
      await expect(d).toBeHidden()
    }
  })
})
