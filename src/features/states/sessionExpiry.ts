// The session ran out (G6-C7): a call answered 401 while the app was signed in (RestService's interceptor). The app
// is marked signed out on this device without a SignOut call (G4-C7's UserStore.endSession), the stamps kept on this
// device stay in the parent's key (G1-C6's queue; only a confirmed sign out clears them), and the announcer strip
// (p14 B: no dialog, the page stays readable) carries "You've been signed out" with a Sign in button, which opens
// `/sign-in?reason=expired&next=<path>` to come back to the page the parent was on.
import { create } from 'zustand';

import { signInPath } from '../../routing/returnPath';

type State = {
  /** The strip shows "You've been signed out". */
  open: boolean;
  /** The page the parent was on when the session ran out (path and query). */
  next: string | null;
};

export const useSessionExpiryStore = create<State>()(() => ({ open: false, next: null }));

let pending = false;

/**
 * Ends the session on this device and shows the strip, once. It runs after the current task: a save that got the 401
 * first finishes its own failure handling (G1's queue keeps the stamp in the parent's key) before the app lets go of
 * the parent. The strip opens after `endSession`, so "signed in again" is the only thing that takes it back.
 */
export function expireSession(next: string | null, endSession: () => void): void {
  if (pending || useSessionExpiryStore.getState().open) return;
  pending = true;
  setTimeout(() => {
    pending = false;
    endSession();
    useSessionExpiryStore.setState({ open: true, next });
  }, 0);
}

export function closeSessionExpired(): void {
  useSessionExpiryStore.setState({ open: false });
}

/** Where "Sign in" goes: `/sign-in?reason=expired&next=<path>`. */
export const expiredSignInPath = (next: string | null): string => signInPath({ reason: 'expired', next });
