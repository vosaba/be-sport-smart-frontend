// Where to go after signing in (G6-C2): the `next` of /sign-in?next=<path>, and the path kept across a Google or
// GitHub round trip (sessionStorage `bss.returnTo`). Only same-origin paths are ever used: anything else is ignored.

import { routes } from '../routes';
import { safeNextPath } from '../routing/returnPath';

const WAY_IN: string[] = [routes.signIn, routes.signUp, routes.forgotPassword];

/** sessionStorage key of the path to return to after a provider sign-in (read by the landing redirect). */
export const RETURN_TO_KEY = 'bss.returnTo';

/**
 * A path that is safe to navigate to after sign-in, or null. The rules are `safeNextPath`'s (G6-C7: a path of this app,
 * never another site, never a way-in page; the fragment is dropped), plus: no spaces, which no real path holds.
 */
export function returnPath(value: string | null | undefined): string | null {
  if (typeof value !== 'string' || /\s/.test(value)) return null;
  const safe = safeNextPath(value);
  // Routes match without regard to case: /SIGN-IN is the sign-in page too.
  if (safe && WAY_IN.includes(safe.split('?')[0].replace(/\/+$/, '').toLowerCase())) return null;
  return safe;
}

/** Remembers where to go once a provider sign-in has brought the parent back. Nothing valid → nothing kept. */
export function storeReturnTo(value: string | null | undefined): void {
  const path = returnPath(value);
  try {
    if (path) sessionStorage.setItem(RETURN_TO_KEY, path);
    else sessionStorage.removeItem(RETURN_TO_KEY);
  } catch {
    // Storage blocked: the parent lands on the usual page.
  }
}

/** The kept path, if it is still valid. Does not clear it: call clearReturnTo once the redirect has happened. */
export function peekReturnTo(): string | null {
  try {
    return returnPath(sessionStorage.getItem(RETURN_TO_KEY));
  } catch {
    return null;
  }
}

export function clearReturnTo(): void {
  try {
    sessionStorage.removeItem(RETURN_TO_KEY);
  } catch {
    // Nothing was kept.
  }
}
