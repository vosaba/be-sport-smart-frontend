// Is the app offline? (G6-C7.) Two signals, one state:
// - the browser's own `offline` / `online` events and `navigator.onLine` (reason 'browser');
// - an API call that got no answer at all while the browser thinks it is online: the server can't be reached
//   (reason 'network'; e.g. the API is down). The browser fires no `online` event when the server comes back, so
//   while the reason is 'network' a probe asks the server again now and then, and any answer from any call ends it.
// When the connection is back, every listener of onReconnect() runs: SharedStates hangs the stores' retries there
// (the stamps kept on this device by G1's queue, failed loads). G1's PendingStampsSync also flushes on the browser's
// `online` event by itself; a second flush is harmless (it finds nothing waiting).
//
// The same store holds the one server-error message of the announcer strip (p14 B): a page whose refresh failed while
// it still shows its last results announces it with a retry, and takes it back when it recovers or leaves.
//
// This module imports nothing from the app, so the API layer and tests can use it freely.
import { create } from 'zustand';

export type OfflineReason = 'browser' | 'network';
export type ReconnectCause = 'browser' | 'server';

/** A refresh that failed while the page keeps its last results: the strip's bold lead, the short rest, and the retry. */
export interface ServerErrorNotice {
  /** Who announced it (a page); one notice per source. */
  source: string;
  lead: string;
  rest: string;
  retry?: () => void;
}

type State = {
  offline: boolean;
  reason: OfflineReason | null;
  serverError: ServerErrorNotice | null;
};

export const useConnectionStore = create<State>()(() => ({ offline: false, reason: null, serverError: null }));

/** True while the app is offline, i.e. while the announcer strip says "offline" (G1's save bar then leaves "You look offline" to it). */
export const useOfflineBannerShown = (): boolean => useConnectionStore((s) => s.offline);

/** The waits between probes while the server can't be reached: 5 s, 10 s, 20 s, then every 30 s. */
export const PROBE_DELAYS_MS = [5_000, 10_000, 20_000, 30_000] as const;

type Probe = () => Promise<unknown>;
type Listener = (cause: ReconnectCause) => void;

let probe: Probe | null = null;
let probeTimer: ReturnType<typeof setTimeout> | null = null;
let probeAttempt = 0;
const listeners = new Set<Listener>();

const browserOffline = (): boolean => typeof navigator !== 'undefined' && navigator.onLine === false;

function stopProbe(): void {
  if (probeTimer) clearTimeout(probeTimer);
  probeTimer = null;
  probeAttempt = 0;
}

function scheduleProbe(): void {
  if (probeTimer || !probe) return;
  const delay = PROBE_DELAYS_MS[Math.min(probeAttempt, PROBE_DELAYS_MS.length - 1)];
  probeAttempt++;
  probeTimer = setTimeout(() => {
    probeTimer = null;
    const { offline, reason } = useConnectionStore.getState();
    if (!offline || reason !== 'network' || !probe) return;
    probe().then(() => reportReachable(), () => scheduleProbe());
  }, delay);
}

function back(cause: ReconnectCause): void {
  stopProbe();
  useConnectionStore.setState({ offline: false, reason: null });
  for (const listener of [...listeners]) {
    try {
      listener(cause);
    } catch {
      // One store's retry failing must not stop the others.
    }
  }
}

/** An API call got no answer (network error). */
export function reportNetworkError(): void {
  const { offline } = useConnectionStore.getState();
  if (browserOffline()) {
    if (!offline) useConnectionStore.setState({ offline: true, reason: 'browser' });
    return;
  }
  if (offline) return;
  useConnectionStore.setState({ offline: true, reason: 'network' });
  scheduleProbe();
}

/** Shows the server-error line in the strip (replaces the last one). */
export function announceServerError(notice: ServerErrorNotice): void {
  useConnectionStore.setState({ serverError: notice });
}

/** Takes the server-error line back, if `source` announced it (a page that recovers or goes away). */
export function clearServerError(source: string): void {
  if (useConnectionStore.getState().serverError?.source === source) useConnectionStore.setState({ serverError: null });
}

/** The server answered a call (any status). */
export function reportReachable(): void {
  const { offline, reason } = useConnectionStore.getState();
  // The browser's own offline state ends with its `online` event, not with an answer from a cache or a service.
  if (!offline || reason === 'browser') return;
  back('server');
}

/** The browser went offline. */
export function reportBrowserOffline(): void {
  stopProbe();
  useConnectionStore.setState({ offline: true, reason: 'browser' });
}

/** The browser is online again. */
export function reportBrowserOnline(): void {
  if (!useConnectionStore.getState().offline) return;
  back('browser');
}

/**
 * "Retry" on the offline strip: asks the server now instead of waiting for the next probe. An answer ends the offline
 * state like any answer does; a browser that says it is offline stays offline until its `online` event.
 */
export function retryConnection(): void {
  if (!probe || browserOffline()) return;
  stopProbe();
  probe().then(() => reportReachable(), () => scheduleProbe());
}

/** Runs `listener` each time the connection comes back. Returns the unsubscribe. */
export function onReconnect(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** How to ask the server whether it is back (any answer counts). Null: no probe. */
export function setConnectionProbe(next: Probe | null): void {
  probe = next;
  if (!next) stopProbe();
  else if (useConnectionStore.getState().reason === 'network') scheduleProbe();
}

/**
 * Listens to the browser's `online` and `offline` events and starts from `navigator.onLine`. Returns the function that
 * stops listening.
 */
export function watchConnection(): () => void {
  if (typeof window === 'undefined') return () => undefined;
  if (browserOffline()) reportBrowserOffline();
  const off = () => reportBrowserOffline();
  const on = () => reportBrowserOnline();
  window.addEventListener('offline', off);
  window.addEventListener('online', on);
  return () => {
    window.removeEventListener('offline', off);
    window.removeEventListener('online', on);
  };
}

/** Back to online, no probe, no listeners (tests). */
export function resetConnection(): void {
  stopProbe();
  listeners.clear();
  probe = null;
  useConnectionStore.setState({ offline: false, reason: null, serverError: null });
}
