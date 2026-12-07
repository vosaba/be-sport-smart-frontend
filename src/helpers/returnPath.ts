// Where to go after signing in (G6-C2): the `next` of /sign-in?next=<path>, and the path kept across a Google or
// GitHub round trip (sessionStorage `bss.returnTo`). Only same-origin paths are ever used: anything else is ignored.

/** sessionStorage key of the path to return to after a provider sign-in (read by the landing redirect). */
export const RETURN_TO_KEY = 'bss.returnTo';

// The way-in pages: going "back" to one of them after signing in would show the form again.
const WAY_IN = ['/sign-in', '/sign-up', '/forgot-password'];

/**
 * A path that is safe to navigate to after sign-in, or null. Accepts only `/something` (path, query, fragment):
 * not `//host`, not `/\host` (browsers read a backslash as a slash), no scheme, no control characters or spaces, and
 * never a sign-in, sign-up or forgot-password page.
 */
export function returnPath(value: string | null | undefined): string | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2000) return null;
  if (!value.startsWith('/') || value.startsWith('//')) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000- \u007f]/.test(value)) return null;
  let url: URL;
  try {
    url = new URL(value, 'https://bss.invalid');
  } catch {
    return null;
  }
  if (url.origin !== 'https://bss.invalid') return null;
  const path = url.pathname.replace(/\/+$/, '').toLowerCase();
  if (WAY_IN.includes(path)) return null;
  return value;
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
