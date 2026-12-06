// The sport catalogue (01-base B4, spec in G2-C1), GetSportCatalog loaded once per session. A failure, a
// CatalogNotReady answer (503 while the server's cache warms) or an empty answer is never kept as the catalogue: the
// store retries after 2, 5, 15 and 45 s, then every 60 s, for as long as a page needs it (useSportCatalog mounted,
// or retain() held). Not tied to a sign-in: the catalogue is the same for everyone.
import { useEffect, useMemo } from 'react';
import { create } from 'zustand';

import { coreApi } from '../api/core';
import { toSaveError } from '../api/errors';
import type { SaveError } from '../domain/athlete';
import { now } from '../domain/clock';
import {
  byKey, bySlug, type CatalogueEntry, type CatalogueSport, groupOfPosition, requiresFor, type SportCatalogue,
} from '../domain/sports/catalogue';

/** The waits before the first four retries; after them, CATALOGUE_RETRY_EVERY_MS. */
export const CATALOGUE_RETRY_DELAYS_MS = [2_000, 5_000, 15_000, 45_000] as const;
export const CATALOGUE_RETRY_EVERY_MS = 60_000;

/** idle: never asked · loading: a request is out · ready: loaded · waiting: the last attempt failed (see `error`). */
export type CatalogueStatus = 'idle' | 'loading' | 'ready' | 'waiting';

type State = {
  status: CatalogueStatus;
  catalogue: SportCatalogue | null;
  /** The last failure (kind server and code CatalogNotReady while the server warms up); null once loaded. */
  error: SaveError | null;
  /** Failed attempts in a row. */
  failures: number;
  /** When the next retry runs (epoch ms); null when none is scheduled (loaded, or no page needs the catalogue). */
  retryAt: number | null;
};

type Lookups = {
  /** A sport or position slug → `{ sport, position? }`: 'volleyball-setter' → Volleyball with Setter. Null if unknown or not loaded. */
  bySlug: (slug: string) => CatalogueEntry | null;
  /** A sport key (catalogue row) → the row. Null if unknown or not loaded. */
  byKey: (key: string) => CatalogueSport | null;
  /** A position key → its sport ('libero' → Volleyball). */
  groupOfPosition: (positionKey: string) => CatalogueSport | null;
  /** A sport's or position's `requires` (measure names); [] if unknown or not loaded. */
  requiresFor: (key: string) => string[];
};

type Actions = Lookups & {
  /** Loads unless loaded; resolves with the catalogue, or rejects with this attempt's SaveError (retries go on while a page needs it). */
  ensureLoaded: () => Promise<SportCatalogue>;
  /** A page needs the catalogue: loads it if needed and keeps retrying until released. Returns the release. */
  retain: () => () => void;
  /** Tries again now (a Retry button, or a refresh). */
  retryNow: () => Promise<SportCatalogue>;
  /** Back to idle (tests). */
  reset: () => void;
};

export type SportCatalogStore = State & Actions;

let inFlight: Promise<SportCatalogue> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let demand = 0;
let generation = 0;

/** The wait before retry number `failures` (1-based): 2, 5, 15, 45 s, then 60 s; at least what the server asked. */
export function catalogueRetryDelay(failures: number, retryAfterMs?: number): number {
  const step = failures <= CATALOGUE_RETRY_DELAYS_MS.length ? CATALOGUE_RETRY_DELAYS_MS[Math.max(0, failures - 1)] : CATALOGUE_RETRY_EVERY_MS;
  return Math.max(step, retryAfterMs ?? 0);
}

const emptyState = (): State => ({ status: 'idle', catalogue: null, error: null, failures: 0, retryAt: null });

export const useSportCatalogStore = create<SportCatalogStore>()((set, get) => {
  const clearTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const scheduleRetry = () => {
    clearTimer();
    const { status, failures, error } = get();
    if (status !== 'waiting' || demand === 0) {
      set({ retryAt: null });
      return;
    }
    const delay = catalogueRetryDelay(failures, error?.retryAfterMs);
    set({ retryAt: now().getTime() + delay });
    timer = setTimeout(() => {
      timer = null;
      load().catch(() => undefined);
    }, delay);
  };

  const load = (): Promise<SportCatalogue> => {
    const loaded = get().catalogue;
    if (loaded) return Promise.resolve(loaded);
    if (inFlight) return inFlight;
    clearTimer();
    const gen = generation;
    set({ status: 'loading', retryAt: null });
    const request = coreApi.getSportCatalog()
      .then((catalogue) => {
        if (gen === generation) set({ status: 'ready', catalogue, error: null, failures: 0, retryAt: null });
        return catalogue;
      })
      .catch((error: unknown) => {
        const e = toSaveError(error);
        if (gen === generation) {
          set({ status: 'waiting', error: e, failures: get().failures + 1 });
          scheduleRetry();
        }
        throw e;
      })
      .finally(() => {
        if (inFlight === request) inFlight = null;
      });
    inFlight = request;
    return request;
  };

  const withCatalogue = <T>(fallback: T, read: (c: SportCatalogue) => T): T => {
    const catalogue = get().catalogue;
    return catalogue ? read(catalogue) : fallback;
  };

  return {
    ...emptyState(),

    ensureLoaded: () => load(),

    retain: () => {
      demand++;
      const { status } = get();
      if (status === 'idle' || (status === 'waiting' && !timer)) load().catch(() => undefined);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        demand = Math.max(0, demand - 1);
        if (demand === 0 && timer) {
          clearTimer();
          set({ retryAt: null });
        }
      };
    },

    retryNow: () => load(),

    reset: () => {
      generation++;
      clearTimer();
      inFlight = null;
      demand = 0;
      set(emptyState());
    },

    bySlug: (slug) => withCatalogue(null, (c) => bySlug(c, slug)),
    byKey: (key) => withCatalogue(null, (c) => byKey(c, key)),
    groupOfPosition: (positionKey) => withCatalogue(null, (c) => groupOfPosition(c, positionKey)),
    requiresFor: (key) => withCatalogue([], (c) => requiresFor(c, key)),
  };
});

export type SportCatalogView = Lookups & {
  status: CatalogueStatus;
  catalogue: SportCatalogue | null;
  /** The catalogue length ("of 33"); null until loaded. */
  total: number | null;
  error: SaveError | null;
  retry: () => void;
};

const retryCatalogue = () => {
  useSportCatalogStore.getState().retryNow().catch(() => undefined);
};

/**
 * The loaded catalogue and its lookups. Mounting it says "this page needs the catalogue": it loads once per session
 * and retries while mounted. `active: false` reads without asking for it.
 */
export function useSportCatalog(active = true): SportCatalogView {
  const status = useSportCatalogStore((s) => s.status);
  const catalogue = useSportCatalogStore((s) => s.catalogue);
  const error = useSportCatalogStore((s) => s.error);
  useEffect(() => (active ? useSportCatalogStore.getState().retain() : undefined), [active]);
  return useMemo<SportCatalogView>(() => ({
    status,
    catalogue,
    total: catalogue?.total ?? null,
    error,
    retry: retryCatalogue,
    bySlug: (slug) => (catalogue ? bySlug(catalogue, slug) : null),
    byKey: (key) => (catalogue ? byKey(catalogue, key) : null),
    groupOfPosition: (positionKey) => (catalogue ? groupOfPosition(catalogue, positionKey) : null),
    requiresFor: (key) => (catalogue ? requiresFor(catalogue, key) : []),
  }), [status, catalogue, error]);
}
