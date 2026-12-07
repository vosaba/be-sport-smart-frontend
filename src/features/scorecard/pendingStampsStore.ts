// Stamps kept on this device until they save (G1-C6 owns the offline queue; 01-base B3b.5). Only the signed-in
// source queues: guest stamps already live on the device card, and the shared link opens no slip. B3b's save() never
// queues; it rejects with a typed SaveError, and this store sorts the failures by kind (it never reads status codes).
//
// Persisted per parent in localStorage under `bss.pendingStamps.<userId>` (B3b's UserStore.userId, never the email).
// Kept until they save, or until the parent confirms sign out (G4-C7 calls clearPendingStamps()).
//
//   kind          | what happens to the stamp
//   offline       | kept; retried on Retry, the `online` event and app start
//   server        | kept; retried on Retry, the `online` event and app start
//   rateLimited   | kept; retried after retryAfterMs, else with backoff (30 s, 1 min, 2 min, then every 5 min)
//   unauthorized  | kept; the save bar asks the parent to sign in again; flushed after sign-in
//   invalid       | dropped, with the snackbar "Couldn’t save {Measure}." (+ the code's text when known)
//   notFound      | dropped (the athlete is gone), with the same snackbar
//   readOnly      | never queued
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

import { isSaveError, toSaveError } from '../../api/errors';
import type { Notation, SaveError, SaveErrorKind, StampInput } from '../../domain/athlete';
import { now } from '../../domain/clock';
import { useAthleteStore } from '../../stores/AthleteStore';

import { markFlushed } from './entrySlipStore';

/** The failures that keep a stamp on the device. */
export type QueueKind = 'offline' | 'server' | 'rateLimited' | 'unauthorized';

/** keep: queued and retried; drop: thrown away with a snackbar; never: not a queue matter (the slip handles it). */
export type QueuePolicy = 'keep' | 'drop' | 'never';

const POLICY: Record<SaveErrorKind, QueuePolicy> = {
  offline: 'keep',
  server: 'keep',
  rateLimited: 'keep',
  unauthorized: 'keep',
  invalid: 'drop',
  notFound: 'drop',
  readOnly: 'never',
};

export const queuePolicy = (kind: SaveErrorKind): QueuePolicy => POLICY[kind];

/** One stamp kept on the device. */
export interface PendingStamp {
  athleteId: string;
  measure: string;
  value?: string;
  notation?: Notation;
  /** YYYY-MM-DD, the stamp's day. */
  measuredOn: string;
  /** When it was queued (ms). */
  queuedAt: number;
}

type State = {
  /** Oldest first. The same athlete, measure and day keeps only the newest. */
  items: PendingStamp[];
  /** Why the last save or flush failed (the save bar's words); null when nothing is waiting. */
  kind: QueueKind | null;
  /** A flush is running. */
  flushing: boolean;
};

/** Rate limited without Retry-After: 30 s, 1 min, 2 min, then every 5 min. */
export const RATE_LIMIT_BACKOFF_MS = [30_000, 60_000, 120_000, 300_000] as const;

const KEY_PREFIX = 'bss.pendingStamps.';

/** The per-parent localStorage key (keys are bss.<name>.<userId>, never the email). */
export const pendingStorageKey = (userId: string): string => `${KEY_PREFIX}${userId}`;

// The parent whose stamps are in the store. The storage below reads and writes only their key.
let boundUser: string | null = null;

const perParentStorage: StateStorage = {
  getItem: () => {
    if (!boundUser) return null;
    try {
      return localStorage.getItem(pendingStorageKey(boundUser));
    } catch {
      return null;
    }
  },
  setItem: (_name, value) => {
    if (!boundUser) return;
    try {
      const parsed = JSON.parse(value) as { state?: { items?: unknown[] } };
      // Nothing waiting: no key left behind.
      if (!parsed.state?.items?.length) localStorage.removeItem(pendingStorageKey(boundUser));
      else localStorage.setItem(pendingStorageKey(boundUser), value);
    } catch {
      // Storage full or blocked: the stamps stay for this visit only.
    }
  },
  removeItem: () => {
    if (!boundUser) return;
    try {
      localStorage.removeItem(pendingStorageKey(boundUser));
    } catch {
      // ignore
    }
  },
};

const initial = (): State => ({ items: [], kind: null, flushing: false });

export const usePendingStampsStore = create<State>()(persist(() => initial(), {
  name: 'bss.pendingStamps',
  version: 1,
  storage: createJSONStorage(() => perParentStorage),
  partialize: (s) => ({ items: s.items, kind: s.kind }),
  merge: (persisted, current) => {
    const p = (persisted ?? {}) as Partial<State>;
    const items = Array.isArray(p.items) ? p.items.filter(isPendingStamp) : [];
    return { ...current, items, kind: items.length ? p.kind ?? 'offline' : null };
  },
  skipHydration: true,
}));

function isPendingStamp(x: unknown): x is PendingStamp {
  const i = x as PendingStamp;
  return !!i && typeof i.athleteId === 'string' && typeof i.measure === 'string' && typeof i.measuredOn === 'string'
    && (typeof i.value === 'string' || i.notation === 'NotSure' || i.notation === 'DidntTest');
}

const sameBox = (a: Pick<PendingStamp, 'athleteId' | 'measure' | 'measuredOn'>, b: Pick<PendingStamp, 'athleteId' | 'measure' | 'measuredOn'>) =>
  a.athleteId === b.athleteId && a.measure === b.measure && a.measuredOn === b.measuredOn;

const toStampInput = (p: PendingStamp): StampInput => ({
  measure: p.measure, measuredOn: p.measuredOn, ...(p.notation ? { notation: p.notation } : { value: p.value }),
});

// ------------------------------------------------------------------------------------------------ dropped stamps

/** Told about stamps thrown away (invalid, notFound): PendingStampsSync shows the snackbar. */
export type DropNotice = (dropped: PendingStamp[], error: SaveError) => void;
let dropNotice: DropNotice | null = null;

export function setDropNotice(notice: DropNotice | null): void {
  dropNotice = notice;
}

// ------------------------------------------------------------------------------------------------ rate limit timer

let retryTimer: ReturnType<typeof setTimeout> | null = null;
let rateAttempts = 0;

function cancelRetry(): void {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
}

/** The wait before the next try after a 429: Retry-After when given, else the backoff step. */
export function rateLimitDelay(error: Pick<SaveError, 'retryAfterMs'>, attempt: number): number {
  if (error.retryAfterMs !== undefined && Number.isFinite(error.retryAfterMs)) return Math.max(0, error.retryAfterMs);
  return RATE_LIMIT_BACKOFF_MS[Math.min(attempt, RATE_LIMIT_BACKOFF_MS.length - 1)];
}

function scheduleRetry(error: SaveError): void {
  cancelRetry();
  const delay = rateLimitDelay(error, rateAttempts);
  rateAttempts++;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void flushPendingStamps();
  }, delay);
}

// ------------------------------------------------------------------------------------------------ actions

/**
 * Sorts a failed save of one stamp by the error's kind: kept (true) or not (false; invalid, notFound and readOnly
 * are the slip's to show). Only the signed-in source calls this.
 */
export function queueStamp(athleteId: string, stamp: StampInput, error: SaveError): boolean {
  if (queuePolicy(error.kind) !== 'keep') return false;
  const item: PendingStamp = {
    athleteId, measure: stamp.measure, measuredOn: stamp.measuredOn, queuedAt: now().getTime(),
    ...(stamp.notation ? { notation: stamp.notation } : { value: stamp.value ?? '' }),
  };
  const items = [...usePendingStampsStore.getState().items.filter((i) => !sameBox(i, item)), item];
  usePendingStampsStore.setState({ items, kind: error.kind as QueueKind });
  if (error.kind === 'rateLimited') scheduleRetry(error);
  return true;
}

/** A stamp of the same box and day saved directly: the older queued one must not overwrite it later. */
export function forgetStamp(athleteId: string, stamp: Pick<StampInput, 'measure' | 'measuredOn'>): void {
  const { items } = usePendingStampsStore.getState();
  const left = items.filter((i) => !sameBox(i, { athleteId, ...stamp }));
  if (left.length !== items.length) usePendingStampsStore.setState({ items: left, ...(left.length ? {} : { kind: null }) });
}

/** Drops everything waiting for the bound parent (G4-C7: when the parent confirms sign out). */
export function clearPendingStamps(): void {
  cancelRetry();
  rateAttempts = 0;
  usePendingStampsStore.setState({ items: [], kind: null });
}

/**
 * Loads the stamps of the parent now signed in (null: nobody, or not a parent). The stamps of the previous parent
 * stay in their own key; nothing is mixed between parents.
 */
export function bindPendingStamps(userId: string | null): void {
  if (userId === boundUser) return;
  cancelRetry();
  rateAttempts = 0;
  boundUser = null;
  usePendingStampsStore.setState(initial());
  boundUser = userId;
  if (userId) void usePendingStampsStore.persist.rehydrate();
}

export const boundPendingUser = (): string | null => boundUser;

/** Back to nothing bound, nothing waiting, storage untouched (tests). */
export function resetPendingStamps(): void {
  cancelRetry();
  rateAttempts = 0;
  boundUser = null;
  usePendingStampsStore.setState(initial());
  flushing = null;
  again = false;
}

// ------------------------------------------------------------------------------------------------ flush

let flushing: Promise<void> | null = null;
let again = false;

/** The signed-in save path is ready for this parent (GetAthletes answered for the bound parent). */
function canFlush(): boolean {
  const a = useAthleteStore.getState();
  if (a.status !== 'ready' || a.sessionKey === null) return false;
  return boundUser === null || a.parentUserId === boundUser;
}

function remove(sent: PendingStamp[]): void {
  const gone = new Set(sent);
  const items = usePendingStampsStore.getState().items.filter((i) => !gone.has(i));
  usePendingStampsStore.setState({ items, ...(items.length ? {} : { kind: null }) });
}

type Outcome = { stop: boolean };

/** Saves one athlete's stamps (one call); an invalid batch is retried stamp by stamp to find the bad one. */
async function flushGroup(athleteId: string, group: PendingStamp[]): Promise<Outcome> {
  try {
    await useAthleteStore.getState().saveValues(athleteId, group.map(toStampInput));
    remove(group);
    rateAttempts = 0;
    markFlushed(athleteId);
    return { stop: false };
  } catch (e: unknown) {
    const error = isSaveError(e) ? e : toSaveError(e);
    if (error.kind === 'invalid' && group.length > 1) {
      for (const one of group) {
        const out = await flushGroup(athleteId, [one]);
        if (out.stop) return out;
      }
      return { stop: false };
    }
    if (queuePolicy(error.kind) === 'keep') {
      usePendingStampsStore.setState({ kind: error.kind as QueueKind });
      if (error.kind === 'rateLimited') scheduleRetry(error);
      // The connection, the session or the rate limit is the same for every athlete: stop here.
      return { stop: true };
    }
    remove(group);
    dropNotice?.(group, error);
    return { stop: false };
  }
}

/**
 * Saves every waiting stamp through the signed-in save path (AthleteStore.saveValues: SaveAthleteValues, then a fresh
 * evaluation, so the source refreshes), one call per athlete. Called on Retry, the `online` event, app start and after
 * sign-in. A flush already running is followed by one more. Does nothing until GetAthletes has answered.
 */
export function flushPendingStamps(): Promise<void> {
  if (flushing) {
    again = true;
    return flushing;
  }
  if (!usePendingStampsStore.getState().items.length || !canFlush()) return Promise.resolve();
  cancelRetry();
  const run = async () => {
    usePendingStampsStore.setState({ flushing: true });
    try {
      do {
        again = false;
        const byAthlete = new Map<string, PendingStamp[]>();
        for (const item of usePendingStampsStore.getState().items) {
          byAthlete.set(item.athleteId, [...(byAthlete.get(item.athleteId) ?? []), item]);
        }
        for (const [athleteId, group] of byAthlete) {
          const out = await flushGroup(athleteId, group);
          if (out.stop) {
            again = false;
            break;
          }
        }
      } while (again && usePendingStampsStore.getState().items.length > 0);
    } finally {
      usePendingStampsStore.setState({ flushing: false });
      flushing = null;
    }
  };
  flushing = run();
  return flushing;
}

// ------------------------------------------------------------------------------------------------ hooks

const EMPTY: PendingStamp[] = [];

/** The stamps waiting for one athlete (oldest first). */
export function usePendingStampsFor(athleteId: string | null): PendingStamp[] {
  const items = usePendingStampsStore((s) => s.items);
  return pick(items, athleteId);
}

const forCache = new WeakMap<PendingStamp[], Map<string, PendingStamp[]>>();
function pick(items: PendingStamp[], athleteId: string | null): PendingStamp[] {
  if (!athleteId || !items.length) return EMPTY;
  let byId = forCache.get(items);
  if (!byId) {
    byId = new Map();
    forCache.set(items, byId);
  }
  let list = byId.get(athleteId);
  if (!list) {
    list = items.filter((i) => i.athleteId === athleteId);
    if (!list.length) list = EMPTY;
    byId.set(athleteId, list);
  }
  return list;
}

/**
 * The number of stamps not saved yet: for one athlete, or for the whole family when no id is given (G4's sign out:
 * "{n} stamps aren’t saved yet").
 */
export function usePendingStampCount(athleteId?: string | null): number {
  return usePendingStampsStore((s) => (athleteId === undefined ? s.items.length : s.items.filter((i) => i.athleteId === athleteId).length));
}

/** Why stamps are waiting, and whether a flush is running. */
export function usePendingQueueState(): { kind: QueueKind | null; flushing: boolean } {
  const kind = usePendingStampsStore((s) => s.kind);
  const flushingNow = usePendingStampsStore((s) => s.flushing);
  return { kind, flushing: flushingNow };
}
