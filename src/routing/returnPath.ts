// Where to go after signing in (G6-C7): `/sign-in?reason=expired&next=<path>`. `next` is only ever a path of this app
// (same origin): an absolute or protocol-relative address, a backslash trick or a control character is refused, so the
// sign-in page can never send anyone to another site. The fragment is dropped (reset tokens live there). The sign-in
// pages themselves are refused too (no loop). Telemetry drops the query string, so `next` never reaches it (B3b.10).
import { routes } from '../routes';

const BASE = 'https://app.invalid';
const NO_RETURN = new Set<string>([routes.signIn, routes.signUp, routes.forgotPassword]);

/** A same-origin path with its query, or null. */
export function safeNextPath(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string' || raw === '' || raw.length > 2048) return null;
  // eslint-disable-next-line no-control-regex
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\') || /[\u0000-\u001f\u007f]/.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw, BASE);
  } catch {
    return null;
  }
  if (url.origin !== BASE) return null;
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (NO_RETURN.has(path)) return null;
  return `${url.pathname}${url.search}`;
}

export type SignInReason = 'expired';

/** `/sign-in`, with why and where to come back to (only a safe `next` is kept). */
export function signInPath(options: { reason?: SignInReason; next?: string | null } = {}): string {
  const params = new URLSearchParams();
  if (options.reason) params.set('reason', options.reason);
  const next = safeNextPath(options.next);
  if (next) params.set('next', next);
  const query = params.toString();
  return query ? `${routes.signIn}?${query}` : routes.signIn;
}

/** The address to open after a successful sign-in: `next` from the sign-in page's query when it is safe, else `/`. */
export function afterSignInPath(search: string): string {
  return safeNextPath(new URLSearchParams(search).get('next')) ?? routes.home;
}
