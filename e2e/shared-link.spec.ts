import { type APIRequestContext, type Browser, expect, type Page, test } from '@playwright/test'

import { command, hasSeed, reseed, signIn, useLocalApi } from './seed'
import { sidewaysScroll } from './support/mockAccount'

// G6-C6 against the real API and the dev seed, as Dana (the seed parent): create a read-only link for Leo, open it in a
// fresh signed-out browser context (read-only card and standings, no edit controls, no sign-out), turn it off, and
// the same link then shows the off state. The code is never printed, logged or attached: it stays in a variable.
// Leo is looked up by name (other runs may reseed); sign-in is retried once; the link is turned off and the family
// reseeded at the end. G6C6_SHOTS=<folder> saves screenshots.

const DESK = { width: 1440, height: 900 }
const PHONE = { width: 375, height: 812 }

async function shot(page: Page, name: string, fullPage = false) {
  const dir = process.env.G6C6_SHOTS
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage })
}

async function leoId(request: APIRequestContext): Promise<string> {
  const response = await command(request, 'athletes/getAthletes', {})
  expect(response.status()).toBe(200)
  const body = (await response.json()) as { athletes: { athlete: { id: string; name: string } }[] }
  return body.athletes.find((a) => a.athlete.name === 'Leo')!.athlete.id
}

async function openFresh(browser: Browser, viewport = DESK) {
  const context = await browser.newContext({ viewport })
  const local = useLocalApi // not a React hook, whatever the name says
  await local(context)
  const requests: string[] = []
  context.on('request', (r) => requests.push(new URL(r.url()).pathname))
  return { context, page: await context.newPage(), requests }
}

test.describe('shared link, seed parent Dana', () => {
  test.skip(!hasSeed(), 'needs the dev seed (.seed-credentials)')
  test.describe.configure({ mode: 'serial' })

  test.beforeEach(async ({ context }) => {
    await useLocalApi(context)
    await signIn(context.request, 'PARENT').catch(() => signIn(context.request, 'PARENT'))
  })

  test.afterAll(async ({ request }) => {
    await signIn(request, 'STAFF').catch(() => undefined)
    await reseed(request).catch(() => undefined)
  })

  test('create for Leo, open signed out, turn off, the same link is off', async ({ page, context, browser }) => {
    const id = await leoId(context.request)
    await command(context.request, 'athletes/revokeAthleteShareLink', { athleteId: id })
    let code = ''
    try {
      // Family: Leo (14) is offered the link; Mia (11) and Ava (9) are not.
      await page.goto('/family')
      await expect(page.getByRole('button', { name: 'Share a read-only link for Leo' })).toBeVisible()
      await expect(page.getByRole('button', { name: /Share a read-only link for (Mia|Ava)/ })).toHaveCount(0)
      await page.getByRole('button', { name: 'Share a read-only link for Leo' }).click()
      await page.getByRole('button', { name: 'Create link' }).click()
      const url = await page.getByTestId('share-url').inputValue()
      code = new URL(url).pathname.split('/').pop() ?? ''
      expect(code.length).toBeGreaterThanOrEqual(20)
      await expect(page.getByRole('link', { name: /Preview what Leo sees/ })).toHaveAttribute('target', '_blank')
      await page.keyboard.press('Escape')
      await expect(page.getByText('Read-only link is on')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Manage Leo’s read-only link' })).toBeVisible()

      // A fresh signed-out browser context opens the link.
      const guest = await openFresh(browser)
      await guest.page.goto(`/shared/${code}`)
      await expect(guest.page.getByRole('heading', { level: 1, name: 'Leo’s card' })).toBeVisible()
      await expect(guest.page.getByText('Read only').first()).toBeVisible()
      await expect(guest.page.getByText('Ask your parent to update your card.')).toBeVisible()
      await expect(guest.page.getByRole('heading', { level: 2, name: 'Standings · 6 to 10' })).toBeVisible()
      await expect(guest.page.locator('a.sc-tile')).toHaveCount(5)
      await expect(guest.page.getByRole('table', { name: /top 10 sports ranked for Leo/ }).locator('tr[data-slug]')).toHaveCount(5)
      // No edit controls, no sign-out, no switcher.
      await expect(guest.page.getByRole('button', { name: /stamped|empty|not sure|edit|save|sign out/i })).toHaveCount(0)
      await expect(guest.page.getByRole('link', { name: /sign out|family|growth|combine/i })).toHaveCount(0)
      // Not indexed, no referrer.
      await expect(guest.page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow')
      await expect(guest.page.locator('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer')
      // Nothing that needs a session was called, and no sign-in state exists.
      expect(guest.requests.filter((p) => p.startsWith('/api/') && !/getSharedAthlete|getSportCatalog/.test(p))).toEqual([])
      expect(await guest.context.cookies()).toEqual([])
      expect(await sidewaysScroll(guest.page)).toBe(0)
      await shot(guest.page, 'shared-1440', true)

      // Phone.
      await guest.page.setViewportSize(PHONE)
      await expect(guest.page.getByRole('tab', { name: 'Standings' })).toBeVisible()
      expect(await sidewaysScroll(guest.page)).toBe(0)
      await shot(guest.page, 'shared-375')
      await guest.page.getByRole('tab', { name: 'Card' }).click()
      expect(await sidewaysScroll(guest.page)).toBe(0)
      for (const tab of await guest.page.getByRole('tab').all()) {
        const box = (await tab.boundingBox())!
        expect(box.height).toBeGreaterThanOrEqual(44)
      }
      await shot(guest.page, 'shared-375-card', true)
      await guest.context.close()

      // Turn it off (with the question), as Dana.
      await page.getByRole('button', { name: 'Manage Leo’s read-only link' }).click()
      await page.getByRole('button', { name: 'Turn link off' }).click()
      await expect(page.getByRole('heading', { name: 'Turn off Leo’s link?' })).toBeVisible()
      await page.getByRole('button', { name: 'Turn link off' }).click()
      await expect(page.getByRole('heading', { name: 'A read-only link for Leo' })).toBeVisible()
      // Focus moves to the new state's main control (the turned-off button is gone), so Escape reaches the dialog.
      await expect(page.getByRole('button', { name: 'Create link' })).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('button', { name: 'Share a read-only link for Leo' })).toBeVisible()

      // The same link now shows the off state, and still never signs anyone out or asks for a session.
      const after = await openFresh(browser)
      await after.page.goto(`/shared/${code}`)
      await expect(after.page.getByRole('heading', { name: 'This link is off.' })).toBeVisible()
      await expect(after.page.getByText('Ask your parent for a new one.')).toBeVisible()
      await expect(after.page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow')
      await shot(after.page, 'shared-off-1440')
      await after.context.close()
    } finally {
      await command(context.request, 'athletes/revokeAthleteShareLink', { athleteId: id })
    }
  })

  test('a made-up code shows the off state, signed in or not (no sign-out)', async ({ page, context }) => {
    await page.goto('/shared/not-a-real-code-0123456789')
    await expect(page.getByRole('heading', { name: 'This link is off.' })).toBeVisible()
    // Dana's session is untouched.
    const response = await command(context.request, 'athletes/getAthletes', {})
    expect(response.status()).toBe(200)
    await page.goto('/family')
    await expect(page.getByRole('heading', { name: 'My athletes' })).toBeVisible()
  })

  test('keyboard: the dialog traps focus, Escape returns it, 44 px hit areas, no sideways scroll at 375', async ({ page, context }) => {
    const id = await leoId(context.request)
    await command(context.request, 'athletes/revokeAthleteShareLink', { athleteId: id })
    try {
      await page.setViewportSize(PHONE)
      await page.goto('/family')
      const open = page.getByRole('button', { name: 'Share a read-only link for Leo' })
      await expect(open).toBeVisible()
      expect((await open.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      expect(await sidewaysScroll(page)).toBe(0)
      await open.focus()
      await page.keyboard.press('Enter')
      const create = page.getByRole('button', { name: 'Create link' })
      await expect(create).toBeFocused()
      expect((await create.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      expect(await sidewaysScroll(page)).toBe(0)
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('share-url')).toBeVisible()
      await shot(page, 'dialog-on-375')
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Manage Leo’s read-only link' })).toBeFocused()
    } finally {
      await command(context.request, 'athletes/revokeAthleteShareLink', { athleteId: id })
    }
  })
})
