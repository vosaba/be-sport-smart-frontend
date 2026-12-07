// The password-reset link (G6-C1): `/forgot-password#uid=<userId>&token=<base64url(token)>`. The fragment never goes to
// the server, but it sits in the address bar and the history, so the page keeps both values in memory and replaces the
// address with the bare path before anything else runs (B3b item 8 also drops fragments from telemetry).

export interface ResetLink {
  userId: string;
  token: string;
}

let captured: ResetLink | null = null;

function parse(hash: string): ResetLink | null {
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const userId = params.get('uid');
  const token = params.get('token');
  return userId && token ? { userId, token } : null;
}

/**
 * The reset link the page was opened with, or null. The first call takes it from the address and clears the address
 * (history.replaceState); later calls (React's double render, a re-render) return the same link from memory.
 */
export function takeResetLink(): ResetLink | null {
  if (typeof window === 'undefined') return captured;
  const hash = window.location.hash;
  if (hash.length > 1) {
    const link = parse(hash);
    // Anything after the # is dropped from the address, a reset link or not.
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    if (link) captured = link;
  }
  return captured;
}

/** Forget the link (the password is changed, or the parent asked for a new one, or left the page). */
export function forgetResetLink(): void {
  captured = null;
}
