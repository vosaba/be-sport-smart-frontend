// Where a guest goes to get an account, and how the way back is remembered: `next` is an address inside the app, never
// a child's name (routing/returnPath keeps only a safe one). G6-C2's pages read `next` and `intent`; G6-C4's account
// prompt builds the same links.
import { routes } from '../../routes';
import { safeNextPath, signInPath as signInWith } from '../../routing/returnPath';

export type AccountIntent = 'add-athlete' | 'combine-day' | 'growth';

/** `/sign-in?next=<path>`: back to the page the guest was on; the landing (`/`) leaves `next` out. */
export const signInPath = (next: string | null): string => signInWith({ next: next === routes.home ? null : next });

/** `/sign-up?next=<path>[&intent=…]`. */
export function signUpPath(next: string | null, intent?: AccountIntent): string {
  const params = new URLSearchParams();
  const safe = next === routes.home ? null : safeNextPath(next);
  if (safe) params.set('next', safe);
  if (intent) params.set('intent', intent);
  const query = params.toString();
  return query ? `${routes.signUp}?${query}` : routes.signUp;
}
