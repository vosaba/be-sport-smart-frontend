import { useCallback, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { returnPath } from '../../helpers/returnPath';
import { useAccountKind } from '../../hooks/useAccountKind';
import { routes } from '../../routes';
import { type AccountIntent, toAccountIntent } from '../guest/guestLinks';

/** The valid `next` of the address (same-origin paths only), or null. */
export function useNext(): string | null {
  const [params] = useSearchParams();
  return returnPath(params.get('next'));
}

/** The `intent` of the address (why the guest is here: add another child, request Combine Day, a Growth sample), or null. */
export function useIntent(): AccountIntent | null {
  const [params] = useSearchParams();
  return toAccountIntent(params.get('intent'));
}

/** `/sign-in` or `/sign-up` with the same `next` and `intent` (G6-C4: the guest's reason survives a switch of page). */
export function wayInLink(path: string, next: string | null, intent: AccountIntent | null): string {
  const params = new URLSearchParams();
  if (next) params.set('next', next);
  if (intent) params.set('intent', intent);
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

/**
 * A parent who is already signed in has no use for a way-in page: it goes on to `next` (or `/`). Pass `hold` while a
 * form is running its own flow (sign-up signs in before it decides where to go).
 */
export function useLeaveWhenSignedIn(hold: boolean): void {
  const account = useAccountKind();
  const navigate = useNavigate();
  const next = useNext();
  useEffect(() => {
    if (hold || account === 'loading' || account === 'guest') return;
    navigate(next ?? routes.home, { replace: true });
  }, [hold, account, next, navigate]);
}

/** Where a finished sign-in goes. */
export function useGoNext(): () => void {
  const navigate = useNavigate();
  const next = useNext();
  return useCallback(() => navigate(next ?? routes.home, { replace: true }), [navigate, next]);
}
