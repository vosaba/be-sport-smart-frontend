import { useCallback, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { returnPath } from '../../helpers/returnPath';
import { useAccountKind } from '../../hooks/useAccountKind';
import { routes } from '../../routes';

/** The valid `next` of the address (same-origin paths only), or null. */
export function useNext(): string | null {
  const [params] = useSearchParams();
  return returnPath(params.get('next'));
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
