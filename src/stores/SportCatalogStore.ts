// The sport catalogue (01-base B4, spec in G2-C1), GetSportCatalog loaded once per session. A failure, a
// CatalogNotReady answer (503 while the server's cache warms) or an empty answer is never kept as the catalogue: the
// store retries after 2, 5, 15 and 45 s, then every 60 s, for as long as a page needs it (useSportCatalog mounted,
// or retain() held). Not tied to a sign-in: the catalogue is the same for everyone.
//
// Sport profiles (G2-C2) come with the catalogue: what each sport uses (`usesFor`, `countsMostFor`, `notUsedFor`). The
// server works them out a few seconds after a start; a catalogue loaded before that has `profilesReady: false` and is
// kept (its `requires` don't wait), and the store asks again after 5, 15 and 45 s, then every 60 s while a page shows
// pips (useSportProfiles mounted, or retainProfiles() held).
import { useEffect, useMemo } from 'react';
import { create } from 'zustand';

import { coreApi } from '../api/core';
import { toSaveError } from '../api/errors';
import type { SaveError } from '../domain/athlete';
import { now } from '../domain/clock';
import {
  byKey, bySlug, type CatalogueEntry, type CatalogueSport, countsMostFor, groupOfPosition, notUsedFor, requiresFor,
  type SportCatalogue, type SportUse, usesFor,
} from '../domain/sports/catalogue';

import { useMeasures, useMeasuresStore } from './MeasuresStore';

/** The waits before the first four retries; after them, CATALOGUE_RETRY_EVERY_MS. */
export const CATALOGUE_RETRY_DELAYS_MS = [2_000, 5_000, 15_000, 45_000] as const;
export const CATALOGUE_RETRY_EVERY_MS = 60_000;

/** While profiles aren't ready: the waits before the first three refetches (with any page needing the catalogue)... */
export const PROFILES_REFETCH_DELAYS_MS = [5_000, 15_000, 45_000] as const;
/** ...then this wait, only while a page shows pips (profile demand). */
export const PROFILES_REFETCH_EVERY_MS = 60_000;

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
  /** Refetches made since a catalogue without profiles was loaded. */
  profileRefetches: number;
  /** When the next refetch for profiles runs (epoch ms); null when none is scheduled. */
  profilesRetryAt: number | null;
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
  /** What a sport or position uses, by level then measure order; null while profiles aren't ready, or when not profiled. */
  usesFor: (key: string) => SportUse[] | null;
  /** Its "what counts most" measures (up to two); [] when not profiled. */
  countsMostFor: (key: string) => string[];
};

type Actions = Lookups & {
  /** Loads unless loaded; resolves with the catalogue, or rejects with this attempt's SaveError (retries go on while a page needs it). */
  ensureLoaded: () => Promise<SportCatalogue>;
  /** A page needs the catalogue: loads it if needed and keeps retrying until released. Returns the release. */
  retain: () => () => void;
  /**
   * A page shows pips: while profiles aren't ready the store keeps asking (5, 15, 45 s, then every 60 s) until released.
   * Holds the catalogue too. Returns the release.
   */
  retainProfiles: () => () => void;
  /**
   * The measures a sport or position doesn't use: the cached GetAvailableMeasures({ includeFacility: true }) list, in
   * its order, minus `uses`. [] when not profiled or the measure list isn't loaded.
   */
  notUsedFor: (key: string) => string[];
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
let profilesTimer: ReturnType<typeof setTimeout> | null = null;
let profilesInFlight: Promise<void> | null = null;
let profileDemand = 0;

/** The wait before profile refetch number `n` (0-based), or null when none should run with this demand. */
export function profilesRefetchDelay(n: number, catalogueDemand: number, pipsDemand: number): number | null {
  if (n < PROFILES_REFETCH_DELAYS_MS.length) return catalogueDemand + pipsDemand > 0 ? PROFILES_REFETCH_DELAYS_MS[n] : null;
  return pipsDemand > 0 ? PROFILES_REFETCH_EVERY_MS : null;
}

/** The wait before retry number `failures` (1-based): 2, 5, 15, 45 s, then 60 s; at least what the server asked. */
export function catalogueRetryDelay(failures: number, retryAfterMs?: number): number {
  const step = failures <= CATALOGUE_RETRY_DELAYS_MS.length ? CATALOGUE_RETRY_DELAYS_MS[Math.max(0, failures - 1)] : CATALOGUE_RETRY_EVERY_MS;
  return Math.max(step, retryAfterMs ?? 0);
}

const emptyState = (): State => ({
  status: 'idle', catalogue: null, error: null, failures: 0, retryAt: null, profileRefetches: 0, profilesRetryAt: null,
});

export const useSportCatalogStore = create<SportCatalogStore>()((set, get) => {
  const clearTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const clearProfilesTimer = () => {
    if (profilesTimer) clearTimeout(profilesTimer);
    profilesTimer = null;
  };

  // While the loaded catalogue has no profiles: the next refetch, if this demand calls for one.
  const scheduleProfilesRefetch = () => {
    clearProfilesTimer();
    const { catalogue, profileRefetches } = get();
    const delay = catalogue && !catalogue.profilesReady ? profilesRefetchDelay(profileRefetches, demand, profileDemand) : null;
    if (delay === null) {
      set({ profilesRetryAt: null });
      return;
    }
    set({ profilesRetryAt: now().getTime() + delay });
    profilesTimer = setTimeout(() => {
      profilesTimer = null;
      refetchProfiles();
    }, delay);
  };

  // Demand dropped: stop a pending refetch that no page needs any more (a needed one keeps its time).
  const releaseProfilesTimer = () => {
    if (profilesTimer && profilesRefetchDelay(get().profileRefetches, demand, profileDemand) === null) {
      clearProfilesTimer();
      set({ profilesRetryAt: null });
    }
  };

  // Asks for the catalogue again; the loaded one stays until a good answer replaces it (a failure keeps it).
  const refetchProfiles = (): Promise<void> => {
    if (profilesInFlight) return profilesInFlight;
    clearProfilesTimer();
    const gen = generation;
    set({ profileRefetches: get().profileRefetches + 1, profilesRetryAt: null });
    const request = coreApi.getSportCatalog()
      .then((catalogue) => {
        if (gen === generation) set({ status: 'ready', catalogue, error: null, failures: 0 });
      })
      .catch(() => undefined)
      .finally(() => {
        if (profilesInFlight === request) profilesInFlight = null;
        if (gen === generation) scheduleProfilesRefetch();
      });
    profilesInFlight = request;
    return request;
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
        if (gen === generation) {
          set({ status: 'ready', catalogue, error: null, failures: 0, retryAt: null, profileRefetches: 0 });
          scheduleProfilesRefetch();
        }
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
      // A catalogue without profiles whose refetches stopped for want of a page: they start again.
      if (status === 'ready' && !profilesTimer && !profilesInFlight) scheduleProfilesRefetch();
      let released = false;
      return () => {
        if (released) return;
        released = true;
        demand = Math.max(0, demand - 1);
        if (demand === 0 && timer) {
          clearTimer();
          set({ retryAt: null });
        }
        releaseProfilesTimer();
      };
    },

    retainProfiles: () => {
      profileDemand++;
      const nothingPending = !profilesTimer && !profilesInFlight;
      const releaseCatalogue = get().retain();
      const { catalogue } = get();
      // A page with pips arrives while profiles are missing and no refetch was pending: ask now.
      if (catalogue && !catalogue.profilesReady && nothingPending) refetchProfiles().catch(() => undefined);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        profileDemand = Math.max(0, profileDemand - 1);
        releaseCatalogue();
        releaseProfilesTimer();
      };
    },

    retryNow: () => load(),

    reset: () => {
      generation++;
      clearTimer();
      clearProfilesTimer();
      inFlight = null;
      profilesInFlight = null;
      demand = 0;
      profileDemand = 0;
      set(emptyState());
    },

    bySlug: (slug) => withCatalogue(null, (c) => bySlug(c, slug)),
    byKey: (key) => withCatalogue(null, (c) => byKey(c, key)),
    groupOfPosition: (positionKey) => withCatalogue(null, (c) => groupOfPosition(c, positionKey)),
    requiresFor: (key) => withCatalogue([], (c) => requiresFor(c, key)),
    usesFor: (key) => withCatalogue(null, (c) => usesFor(c, key)),
    countsMostFor: (key) => withCatalogue([], (c) => countsMostFor(c, key)),
    notUsedFor: (key) => withCatalogue([], (c) => notUsedFor(c, key, useMeasuresStore.getState().measures)),
  };
});

export type SportCatalogView = Lookups & {
  status: CatalogueStatus;
  catalogue: SportCatalogue | null;
  /** The catalogue length ("of 33"); null until loaded. */
  total: number | null;
  /** False until the server has worked out what each sport uses (and while the catalogue isn't loaded). */
  profilesReady: boolean;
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
    profilesReady: catalogue?.profilesReady ?? false,
    usesFor: (key) => (catalogue ? usesFor(catalogue, key) : null),
    countsMostFor: (key) => (catalogue ? countsMostFor(catalogue, key) : []),
  }), [status, catalogue, error]);
}

export type SportProfilesView = SportCatalogView & {
  /** The measures a sport or position doesn't use, in GetAvailableMeasures order; [] when not profiled. */
  notUsedFor: (key: string) => string[];
};

/**
 * What each sport uses, for pages that show pips or "what counts most" (C3 to C6). Mounting it holds the catalogue
 * and, while `profilesReady` is false, keeps asking for profiles (5, 15, 45 s, then every 60 s); it also loads the
 * measure list `notUsedFor` reads. `active: false` reads without asking.
 */
export function useSportProfiles(active = true): SportProfilesView {
  const view = useSportCatalog(false);
  const { measures } = useMeasures();
  useEffect(() => (active ? useSportCatalogStore.getState().retainProfiles() : undefined), [active]);
  const { catalogue } = view;
  return useMemo<SportProfilesView>(() => ({
    ...view,
    notUsedFor: (key) => (catalogue ? notUsedFor(catalogue, key, measures) : []),
  }), [view, catalogue, measures]);
}
