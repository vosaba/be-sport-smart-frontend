// Where a guest goes to get an account, and how the way back is remembered: `next` is an address inside the app, never
// a child's name. G6-C2's pages read `next` and `intent`; G6-C4's account prompt builds the same links.
import { routes } from '../../routes';

export type AccountIntent = 'add-athlete' | 'combine-day' | 'growth';

/** `?next=/standings/volleyball`: slashes stay readable. */
const encodeNext = (next: string): string => encodeURIComponent(next).replace(/%2F/gi, '/');

function withParams(path: string, next: string | null, intent?: AccountIntent): string {
  const parts: string[] = [];
  if (next && next !== routes.home) parts.push(`next=${encodeNext(next)}`);
  if (intent) parts.push(`intent=${intent}`);
  return parts.length ? `${path}?${parts.join('&')}` : path;
}

/** `/sign-in?next=<path>`; the landing (`/`) leaves `next` out. */
export const signInPath = (next: string | null, intent?: AccountIntent): string => withParams(routes.signIn, next, intent);

/** `/sign-up?next=<path>[&intent=…]`. */
export const signUpPath = (next: string | null, intent?: AccountIntent): string => withParams(routes.signUp, next, intent);
