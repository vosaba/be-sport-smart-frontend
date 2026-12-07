import type { Page } from '@playwright/test'

import type { AthleteDto, AthleteSummaryDto } from '../../src/api/types'
import { athletesResponse, ava, evaluationResponse, leo, mia, valuesResponse } from '../../src/test/athleteFixtures'

// Signed-in states without the dev seed: the account and athlete commands are answered in the browser
// (page.route) from the made-up Parker fixtures of the unit tests. Nothing reaches the backend for them; the
// seed-based runs come after B2 (see the G1-C3 report). Other calls (today's dashboard, translations) go through.

export const parker = { leo, mia, ava }
export const PARENT_ID = 'parent-a'
export const EMAIL = 'dana@parker.test'

export type MockAccount =
  | { kind: 'guest' }
  | {
    kind: 'parent'; athletes: AthleteSummaryDto[]; selected?: string; admin?: boolean; failAthletes?: boolean; holdAthletes?: boolean
    /** G5-C4: what GetNotifications answers (NotificationDto shape); none by default. */
    notifications?: unknown[]
    /** G5-C8: what GetCombineDayRequests answers (CombineDayRequestDto shape); none by default. */
    combineDayRequests?: unknown[]
  }
  | { kind: 'staff' }

/** More made-up athletes after the Parker three, for the pill and sheet. */
export const extraAthletes = (n: number): AthleteSummaryDto[] =>
  ['Noah', 'Zoe', 'Sam', 'Ivy'].slice(0, n).map((name, i) => ({
    ...ava,
    athlete: {
      ...(ava.athlete as AthleteDto), id: `${name.toLowerCase()}-id`, name, colour: (['purple', 'orange', 'teal', 'blue'] as const)[i],
      createdAt: `2026-03-0${i + 1}T09:00:00Z`, plays: [],
    },
  }))

const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

export async function mockAccount(page: Page, account: MockAccount): Promise<void> {
  // A guest's first visit opens the welcome sheet (G6-C3), a modal; these tests are about the shell, so it was answered before.
  if (account.kind === 'guest') {
    await page.addInitScript(() => {
      const stored = JSON.parse(localStorage.getItem('bss.guestCard.v1') ?? '{"state":{},"version":1}')
      localStorage.setItem('bss.guestCard.v1', JSON.stringify({ ...stored, state: { ...stored.state, welcomeSeen: true } }))
    })
  }
  if (account.kind === 'parent' && account.selected) {
    const selected = account.selected
    await page.addInitScript(([key, id]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, id) },
      [`bss.selectedAthlete.${PARENT_ID}`, selected])
  }
  await page.route('**/api/v1/identity/getUserInfo', (route) => {
    if (account.kind === 'guest') return route.fulfill({ status: 401, body: '' })
    const roles = account.kind === 'staff' ? ['Admin'] : account.admin ? ['User', 'Admin'] : ['User']
    return route.fulfill(json({ userId: PARENT_ID, email: EMAIL, userName: EMAIL, roles }))
  })
  await page.route('**/api/v1/identity/signOut', (route) => route.fulfill(json({})))
  // G4-C7: the account section on Family.
  await page.route('**/api/v1/identity/getAccount', (route) => account.kind === 'guest'
    ? route.fulfill({ status: 401, body: '' })
    : route.fulfill(json({ email: EMAIL, displayName: 'Dana Parker', hasPassword: true, isAdmin: account.kind === 'staff' || (account.kind === 'parent' && !!account.admin) })))
  // Sport score data (today's admin page) lists no sports here: the page only needs to open. Every admin call it makes
  // is answered here, because an unanswered one reaches the real API without a session, gets 401, and G6-C7's
  // session-expired handling then signs the mocked account out.
  if (account.kind === 'staff' || (account.kind === 'parent' && account.admin)) {
    await page.route('**/api/v1/core/admin/sportManager/**', (route) => route.fulfill(json([])))
  }
  if (account.kind !== 'parent') {
    await page.route('**/api/v1/athletes/**', (route) => route.fulfill({ status: 403, body: '' }))
    return
  }
  await page.route('**/api/v1/athletes/getAthletes', (route) => {
    if (account.holdAthletes) return new Promise<void>(() => undefined) // never answers: the loading state
    return account.failAthletes ? route.fulfill({ status: 500, body: '' }) : route.fulfill(json(athletesResponse(account.athletes)))
  })
  await page.route('**/api/v1/athletes/getAthleteValues', (route) =>
    route.fulfill(json(valuesResponse(route.request().postDataJSON()?.athleteId))))
  await page.route('**/api/v1/athletes/evaluateAthlete', (route) =>
    route.fulfill(json(evaluationResponse(route.request().postDataJSON()?.athleteId))))
  // G6-C6: Family asks whether each teen's read-only link is on (none is, here); an unanswered call would reach the
  // real API without a session, get 401, and G6-C7's session-expired handling would sign the mocked account out.
  await page.route('**/api/v1/athletes/getAthleteShareLink', (route) => route.fulfill(json({ active: false, createdAt: null })))
  // G5-C4: the bell's server items and the Family notification settings (the server's defaults; changes are kept).
  const notifications = account.notifications ?? []
  await page.route('**/api/v1/notifications/getNotifications', (route) =>
    route.fulfill(json({ unreadCount: notifications.length, items: notifications })))
  // G5-C8: every signed-in page reads the Combine Day requests (the Scorecard's T group, Family, sport detail).
  await page.route('**/api/v1/combineDay/getCombineDayRequests', (route) =>
    route.fulfill(json({ requests: account.combineDayRequests ?? [] })))
  await page.route('**/api/v1/notifications/markNotificationsRead', (route) => route.fulfill({ status: 204, body: '' }))
  const preferences = { combineDay: { inApp: true, email: true }, measureAgain: { inApp: true, email: false } }
  await page.route('**/api/v1/notifications/getNotificationPreferences', (route) => route.fulfill(json(preferences)))
  await page.route('**/api/v1/notifications/updateNotificationPreferences', (route) => {
    const body = (route.request().postDataJSON() ?? {}) as Record<string, Record<string, boolean>>
    for (const key of ['combineDay', 'measureAgain'] as const) Object.assign(preferences[key], body[key] ?? {})
    return route.fulfill(json(preferences))
  })
}

/** Pixels the page scrolls sideways (0 when nothing does). */
export const sidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
