// Helpers for the integration tests (`npm run test:integration`): sign in as a dev seed account and point the app's
// API client at the real local backend. Seed passwords arrive through vitest's `inject` (read from the run folder's
// .seed-credentials by vitest.integration.config.ts); they are never printed or logged.
import axios from 'axios';
import { inject } from 'vitest';

import { apiClient } from '../api/client';

declare module 'vitest' {
  export interface ProvidedContext {
    apiBase: string;
    seedCredentials: Record<string, string> | null;
  }
}

export type SeedAccount = 'PARENT' | 'NEW_PARENT' | 'STAFF';

export const hasSeed = (): boolean => inject('seedCredentials') !== null;

export interface SeedIds {
  seedDay: string;
  parentUserId: string;
  secondParentUserId: string;
  staffUserId: string;
  athletes: { Leo: string; Mia: string; Ava: string };
}

const base = () => inject('apiBase');

/** Signs in through the identity API and returns the session cookie header. */
export async function signInAs(account: SeedAccount): Promise<string> {
  const credentials = inject('seedCredentials');
  if (!credentials) throw new Error('No .seed-credentials');
  const response = await axios.post(`${base()}/api/v1/identity/signIn`,
    { email: credentials[`SEED_${account}_EMAIL`], password: credentials[`SEED_${account}_PASSWORD`] },
    { adapter: 'http', validateStatus: () => true });
  if (response.status !== 200) throw new Error(`Seed sign-in failed for ${account}: ${response.status}`);
  const cookies = (response.headers['set-cookie'] ?? []).map((c: string) => c.split(';')[0]);
  return cookies.join('; ');
}

/** Makes the app's API client talk to the real backend as this session (Node's http, so no browser CORS). */
export function useSession(cookie: string | null): void {
  apiClient.defaults.baseURL = `${base()}/api/v1/`;
  apiClient.defaults.adapter = 'http';
  if (cookie) apiClient.defaults.headers.common.Cookie = cookie;
  else delete apiClient.defaults.headers.common.Cookie;
}

/** Re-creates the seed family dated from today (dev only, as the seed staff account) and returns the new ids. */
export async function reseed(): Promise<SeedIds> {
  const cookie = await signInAs('STAFF');
  const response = await axios.post(`${base()}/api/v1/devSeed/reseed`, {}, { adapter: 'http', headers: { Cookie: cookie } });
  return response.data as SeedIds;
}
