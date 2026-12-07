// Where a guest goes to get an account, and how the way back is remembered: `next` is an address inside the app, never
// a child's name (routing/returnPath keeps only a safe one). G6-C2's pages read `next` and `intent`; G6-C4's account
// prompt builds the same links.
import { routes } from '../../routes';
import { safeNextPath, signInPath as signInWith } from '../../routing/returnPath';

export type AccountIntent = 'add-athlete' | 'combine-day' | 'growth';

export const ACCOUNT_INTENTS: readonly AccountIntent[] = ['add-athlete', 'combine-day', 'growth'];

/** An intent from an address or storage, or null when it isn't one of the three. */
export function toAccountIntent(value: string | null | undefined): AccountIntent | null {
  return ACCOUNT_INTENTS.find((intent) => intent === value) ?? null;
}

/** `/sign-in?next=<path>[&intent=…]`: back to the page the guest was on; the landing (`/`) leaves `next` out. */
export function signInPath(next: string | null, intent?: AccountIntent | null): string {
  const base = signInWith({ next: next === routes.home ? null : next });
  return intent ? `${base}${base.includes('?') ? '&' : '?'}intent=${intent}` : base;
}

/** `/sign-up?next=<path>[&intent=…]`. */
export function signUpPath(next: string | null, intent?: AccountIntent): string {
  const params = new URLSearchParams();
  const safe = next === routes.home ? null : safeNextPath(next);
  if (safe) params.set('next', safe);
  if (intent) params.set('intent', intent);
  const query = params.toString();
  return query ? `${routes.signUp}?${query}` : routes.signUp;
}
