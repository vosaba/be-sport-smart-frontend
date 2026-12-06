// The session ran out (G6-C7): a call answered 401 while the app was signed in (RestService's interceptor). The app
// is marked signed out on this device without a SignOut call (G4-C7's UserStore.endSession), the stamps kept on this
// device stay in the parent's key (G1-C6's queue; only a confirmed sign out clears them), and a dialog asks the parent
// to sign in again, coming back to the page they were on (`/sign-in?reason=expired&next=<path>`).
import { create } from 'zustand';

import { signInPath } from '../../routing/returnPath';

type State = {
  open: boolean;
  /** The page the parent was on when the session ran out (path and query). */
  next: string | null;
};

export const useSessionExpiryStore = create<State>()(() => ({ open: false, next: null }));

/**
 * Opens the dialog once and marks the app signed out. `endSession` runs after the current task: a save that got the
 * 401 first finishes its own failure handling (G1's queue keeps the stamp in the parent's key) before the app lets go
 * of the parent.
 */
export function expireSession(next: string | null, endSession: () => void): void {
  if (useSessionExpiryStore.getState().open) return;
  useSessionExpiryStore.setState({ open: true, next });
  setTimeout(endSession, 0);
}

export function closeSessionExpired(): void {
  useSessionExpiryStore.setState({ open: false });
}

/** Where "Sign in" goes: `/sign-in?reason=expired&next=<path>`. */
export const expiredSignInPath = (next: string | null): string => signInPath({ reason: 'expired', next });
