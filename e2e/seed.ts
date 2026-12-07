import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import type { APIRequestContext, BrowserContext } from '@playwright/test'

// The dev seed for signed-in browser flows: made-up .test accounts on the local backend, never real users. Passwords
// come from the run folder's .seed-credentials (BSS_SEED_CREDENTIALS overrides the path) and stay in memory: never
// printed, never in a trace (sign-in goes through the API request context, not typed into the page).
export const API = process.env.BSS_API ?? 'http://localhost:8080'
const credentialsPath = process.env.BSS_SEED_CREDENTIALS ?? join(homedir(), 'projects/run/be-sport-smart/.seed-credentials')

export type SeedAccount = 'PARENT' | 'NEW_PARENT' | 'STAFF'

export interface SeedIds {
  seedDay: string
  parentUserId: string
  secondParentUserId: string
  staffUserId: string
  athletes: { Leo: string; Mia: string; Ava: string }
}

function credentials(): Record<string, string> | null {
  if (!existsSync(credentialsPath)) return null
  return Object.fromEntries(readFileSync(credentialsPath, 'utf8').split('\n')
    .filter((line) => line.includes('=') && !line.startsWith('#'))
    .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim()]))
}

export const hasSeed = (): boolean => credentials() !== null

/** Signs the request context (and so its browser context) in as a seed account. */
export async function signIn(request: APIRequestContext, account: SeedAccount): Promise<void> {
  const values = credentials()
  if (!values) throw new Error('No .seed-credentials')
  const response = await request.post(`${API}/api/v1/identity/signIn`, {
    data: { email: values[`SEED_${account}_EMAIL`], password: values[`SEED_${account}_PASSWORD`] },
  })
  if (!response.ok()) throw new Error(`Seed sign-in failed for ${account}: ${response.status()}`)
}

/** Re-creates the seed family dated from today (dev only, as the seed staff account). */
export async function reseed(request: APIRequestContext): Promise<SeedIds> {
  await signIn(request, 'STAFF')
  const response = await request.post(`${API}/api/v1/devSeed/reseed`, { data: {} })
  if (!response.ok()) throw new Error(`Reseed failed: ${response.status()}`)
  return (await response.json()) as SeedIds
}

/** POSTs a command as the context's signed-in account. */
export const command = (request: APIRequestContext, path: string, data: object) =>
  request.post(`${API}/api/v1/${path}`, { data })

/**
 * The dev server may call the API at another address (README: the Tailscale address, for the Mac). The Identity
 * cookie is Secure, so a browser only keeps it on a secure origin such as localhost: send the app's API calls to
 * BSS_API (localhost) instead, with the context's cookies.
 */
export async function useLocalApi(context: BrowserContext): Promise<void> {
  const api = new URL(API)
  await context.route((url) => url.pathname.startsWith('/api/') && url.origin !== api.origin, async (route) => {
    const url = new URL(route.request().url())
    try {
      const response = await route.fetch({ url: `${api.origin}${url.pathname}${url.search}` })
      await route.fulfill({ response })
    } catch {
      // The test ended (or the page closed) while the call was in flight.
      await route.abort().catch(() => undefined)
    }
  })
}
