// The signed-in parent's athletes (01-base B3b item 5): the list in family order, the selected athlete (remembered
// per parent in localStorage), the last switch for the shell's toast, and each athlete's latest values and results,
// cached in memory and refetched after a save. Every action rejects with a SaveError (src/api/errors.ts).
// Pages don't read this store directly: they use useCurrentAthlete() and useFamilyResults().
import { create } from 'zustand';

import { type AthleteInput, athletesApi } from '../api/athletes';
import { saveError, toSaveError } from '../api/errors';
import {
  type Athlete, type AthleteResults, byFamilyOrder, DEFAULT_REMEASURE_AFTER_DAYS, type HistoryRow, type LastSwitch,
  type LatestValue, type SaveError, type SaveOutcome, type StampInput, type SwitchSource,
} from '../domain/athlete';
import { now } from '../domain/clock';

export type CacheEntry<T> = { status: 'loading' | 'ready' | 'error'; data?: T; error?: SaveError };
export type LatestValues = Record<string, LatestValue>;
export type AthleteListStatus = 'idle' | 'loading' | 'ready' | 'error';

type State = {
  /** The signed-in parent this state belongs to; null when nobody is (guest, staff). */
  sessionKey: string | null;
  /** ApplicationUser.Id, for the per-parent localStorage key; null until GetUserInfo serves it (B2). */
  parentUserId: string | null;
  /** GetAthletes. 'error' is a state with Retry, never "no athletes". */
  status: AthleteListStatus;
  error: SaveError | null;
  /** Family order: createdAt (ties keep GetAthletes' order). */
  athletes: Athlete[];
  remeasureAfterDays: number;
  selectedAthleteId: string | null;
  lastSwitch: LastSwitch | null;
  values: Record<string, CacheEntry<LatestValues>>;
  results: Record<string, CacheEntry<AthleteResults>>;
};

type Actions = {
  /** Starts (or keeps) the state for this parent; null ends it (signed out, or not a parent). */
  startSession: (session: { parentUserId: string | null | undefined; active: boolean }) => void;
  /** Drops everything (signed out, account deleted). Late answers for the old state are ignored. */
  reset: () => void;
  /** GetAthletes. `quiet` keeps the current list and status while it reloads (after a save). */
  loadAthletes: (options?: { quiet?: boolean }) => Promise<void>;
  /**
   * Selects an athlete of this parent and records the switch for the shell ("Now showing Leo" for every source
   * except 'tab'). Returns false, and changes nothing, for an unknown id.
   */
  selectAthlete: (athleteId: string, source: SwitchSource) => boolean;
  /** Loads the latest values unless cached or loading. */
  ensureValues: (athleteId: string) => Promise<void>;
  /** Runs EvaluateAthlete unless cached or running. */
  ensureResults: (athleteId: string) => Promise<void>;
  /** Refetches values, results and the list's `latest` (keeps showing the cached ones meanwhile). */
  refreshAthlete: (athleteId: string) => Promise<void>;
  loadHistory: (athleteId: string) => Promise<HistoryRow[]>;
  /** SaveAthleteValues, then a fresh EvaluateAthlete and GetAthletes. Never queues (G1-C6 owns the queue). */
  saveValues: (athleteId: string, stamps: StampInput[]) => Promise<SaveOutcome>;
  createAthlete: (input: AthleteInput, consentVersion: string) => Promise<Athlete>;
  /** A changed birth date or gender drops the athlete's cached values and results (age and gender are derived). */
  updateAthlete: (athleteId: string, input: AthleteInput) => Promise<Athlete>;
  /** Removes the athlete; if it was selected, the first remaining one is selected (no switch recorded). */
  deleteAthlete: (athleteId: string, options?: { cancelOpenCombineDay?: boolean }) => Promise<void>;
};

export type AthleteStore = State & Actions;

const SELECTION_KEY = 'bss.selectedAthlete.';

/** The per-parent localStorage key of the selected athlete (keys are bss.<name>.<userId>, never the email). */
export const selectionStorageKey = (parentUserId: string): string => `${SELECTION_KEY}${parentUserId}`;

function readSelection(parentUserId: string | null): string | null {
  if (!parentUserId) return null;
  try {
    return localStorage.getItem(selectionStorageKey(parentUserId));
  } catch {
    return null;
  }
}

function writeSelection(parentUserId: string | null, athleteId: string | null): void {
  if (!parentUserId) return;
  try {
    if (athleteId) localStorage.setItem(selectionStorageKey(parentUserId), athleteId);
    else localStorage.removeItem(selectionStorageKey(parentUserId));
  } catch {
    // Storage full or blocked: the selection lasts for this visit only.
  }
}

/** The stored athlete if it still exists, else the first in family order. */
function pickSelection(preferred: string | null, athletes: Athlete[]): string | null {
  if (preferred && athletes.some((a) => a.id === preferred)) return preferred;
  return athletes[0]?.id ?? null;
}

function without<T>(map: Record<string, T>, key: string): Record<string, T> {
  if (!(key in map)) return map;
  const copy = { ...map };
  delete copy[key];
  return copy;
}

const emptyState = (): State => ({
  sessionKey: null,
  parentUserId: null,
  status: 'idle',
  error: null,
  athletes: [],
  remeasureAfterDays: DEFAULT_REMEASURE_AFTER_DAYS,
  selectedAthleteId: null,
  lastSwitch: null,
  values: {},
  results: {},
});

// Bumped whenever the session changes, so late answers for a previous parent are dropped.
let generation = 0;
let listInFlight: Promise<void> | null = null;
const valuesInFlight = new Map<string, Promise<void>>();
const resultsInFlight = new Map<string, Promise<void>>();

export const useAthleteStore = create<AthleteStore>()((set, get) => {
  const isCurrent = (gen: number) => gen === generation;
  const hasAthlete = (id: string) => get().athletes.some((a) => a.id === id);

  const fetchList = (quiet: boolean): Promise<void> => {
    if (listInFlight) return listInFlight;
    const gen = generation;
    if (!quiet || get().status !== 'ready') set({ status: 'loading', error: null });
    const request = athletesApi.getAthletes()
      .then(({ athletes, remeasureAfterDays }) => {
        if (!isCurrent(gen)) return;
        const sorted = [...athletes].sort(byFamilyOrder);
        const { selectedAthleteId, parentUserId, values, results } = get();
        const selected = pickSelection(selectedAthleteId ?? readSelection(parentUserId), sorted);
        const ids = new Set(sorted.map((a) => a.id));
        set({
          status: 'ready',
          error: null,
          athletes: sorted,
          remeasureAfterDays: remeasureAfterDays ?? DEFAULT_REMEASURE_AFTER_DAYS,
          selectedAthleteId: selected,
          values: Object.fromEntries(Object.entries(values).filter(([id]) => ids.has(id))),
          results: Object.fromEntries(Object.entries(results).filter(([id]) => ids.has(id))),
        });
        writeSelection(parentUserId, selected);
      })
      .catch((error: unknown) => {
        if (!isCurrent(gen)) return;
        const e = toSaveError(error);
        // A quiet reload that fails keeps the list it had; a first load that fails is an error state with Retry.
        if (quiet && get().status === 'ready') throw e;
        set({ status: 'error', error: e });
        throw e;
      })
      .finally(() => {
        if (listInFlight === request) listInFlight = null;
      });
    listInFlight = request;
    return request;
  };

  const fetchEntry = <T>(
    key: 'values' | 'results',
    inFlight: Map<string, Promise<void>>,
    athleteId: string,
    load: () => Promise<T>,
  ): Promise<void> => {
    const running = inFlight.get(athleteId);
    if (running) return running;
    const gen = generation;
    const entry = get()[key][athleteId] as CacheEntry<T> | undefined;
    if (!entry?.data) set({ [key]: { ...get()[key], [athleteId]: { status: 'loading' } } } as Partial<State>);
    const request = load()
      .then((data) => {
        if (!isCurrent(gen)) return;
        set({ [key]: { ...get()[key], [athleteId]: { status: 'ready', data } } } as Partial<State>);
      })
      .catch((error: unknown) => {
        const e = toSaveError(error);
        if (isCurrent(gen)) {
          const previous = get()[key][athleteId] as CacheEntry<T> | undefined;
          // Keep showing cached data after a failed refetch; without data the entry is an error.
          const next: CacheEntry<T> = previous?.data !== undefined
            ? { status: 'ready', data: previous.data, error: e }
            : { status: 'error', error: e };
          set({ [key]: { ...get()[key], [athleteId]: next } } as Partial<State>);
        }
        throw e;
      })
      .finally(() => {
        if (inFlight.get(athleteId) === request) inFlight.delete(athleteId);
      });
    inFlight.set(athleteId, request);
    return request;
  };

  const fetchValues = (athleteId: string) =>
    fetchEntry('values', valuesInFlight, athleteId, () => athletesApi.getLatestValues(athleteId));
  const fetchResults = (athleteId: string) =>
    fetchEntry('results', resultsInFlight, athleteId, () => athletesApi.evaluate(athleteId));

  return {
    ...emptyState(),

    reset: () => {
      generation++;
      listInFlight = null;
      valuesInFlight.clear();
      resultsInFlight.clear();
      set(emptyState());
    },

    startSession: ({ parentUserId, active }) => {
      const sessionKey = active ? parentUserId ?? '~signed-in' : null;
      if (sessionKey === get().sessionKey) return;
      get().reset();
      set({ sessionKey, parentUserId: active ? parentUserId ?? null : null });
      if (active) fetchList(false).catch(() => undefined);
    },

    loadAthletes: (options) => (get().sessionKey ? fetchList(!!options?.quiet) : Promise.resolve()),

    selectAthlete: (athleteId, source) => {
      if (!hasAthlete(athleteId)) return false;
      const { selectedAthleteId: previous, parentUserId } = get();
      set({
        selectedAthleteId: athleteId,
        lastSwitch: { source, at: now().getTime(), athleteId, previousAthleteId: previous, changed: previous !== athleteId },
      });
      writeSelection(parentUserId, athleteId);
      return true;
    },

    ensureValues: (athleteId) => {
      const entry = get().values[athleteId];
      if (entry?.status === 'ready' || !hasAthlete(athleteId)) return Promise.resolve();
      return fetchValues(athleteId);
    },

    ensureResults: (athleteId) => {
      const entry = get().results[athleteId];
      if (entry?.status === 'ready' || !hasAthlete(athleteId)) return Promise.resolve();
      return fetchResults(athleteId);
    },

    refreshAthlete: async (athleteId) => {
      if (!hasAthlete(athleteId)) throw saveError('notFound');
      const outcomes = await Promise.allSettled([
        fetchValues(athleteId), fetchResults(athleteId), fetchList(true),
      ]);
      const failed = outcomes.find((o): o is PromiseRejectedResult => o.status === 'rejected');
      if (failed) throw toSaveError(failed.reason);
    },

    loadHistory: async (athleteId) => {
      if (!hasAthlete(athleteId)) throw saveError('notFound');
      return athletesApi.getHistory(athleteId);
    },

    saveValues: async (athleteId, stamps) => {
      if (!hasAthlete(athleteId)) throw saveError('notFound');
      const gen = generation;
      const latest = await athletesApi.saveValues(athleteId, stamps);
      if (isCurrent(gen)) set({ values: { ...get().values, [athleteId]: { status: 'ready', data: latest } } });

      // The values are saved. Fresh results and the list's `latest` (sharpness, lastHeightOn) follow.
      resultsInFlight.delete(athleteId);
      const [evaluation] = await Promise.allSettled([
        fetchResults(athleteId),
        fetchList(true),
      ]);
      const results = get().results[athleteId]?.data;
      if (evaluation.status === 'rejected' && !results) throw toSaveError(evaluation.reason);
      // A failed re-evaluation keeps the last results (marked with the error) rather than failing a stored save.
      return { latest, results: results as AthleteResults };
    },

    createAthlete: async (input, consentVersion) => {
      const gen = generation;
      const athlete = await athletesApi.createAthlete(input, consentVersion);
      if (!isCurrent(gen)) return athlete;
      const athletes = [...get().athletes.filter((a) => a.id !== athlete.id), athlete].sort(byFamilyOrder);
      const selectedAthleteId = get().selectedAthleteId ?? athlete.id;
      set({ athletes, selectedAthleteId, status: 'ready', error: null });
      writeSelection(get().parentUserId, selectedAthleteId);
      fetchList(true).catch(() => undefined);
      return athlete;
    },

    updateAthlete: async (athleteId, input) => {
      const previous = get().athletes.find((a) => a.id === athleteId);
      if (!previous) throw saveError('notFound');
      const gen = generation;
      const athlete = await athletesApi.updateAthlete(athleteId, input, previous);
      if (!isCurrent(gen)) return athlete;
      const profileChanged = previous.birthYear !== athlete.birthYear || previous.birthMonth !== athlete.birthMonth
        || previous.gender !== athlete.gender;
      set({
        athletes: get().athletes.map((a) => (a.id === athleteId ? athlete : a)).sort(byFamilyOrder),
        ...(profileChanged ? { values: without(get().values, athleteId), results: without(get().results, athleteId) } : {}),
      });
      if (profileChanged) {
        valuesInFlight.delete(athleteId);
        resultsInFlight.delete(athleteId);
      }
      return athlete;
    },

    deleteAthlete: async (athleteId, options) => {
      if (!hasAthlete(athleteId)) throw saveError('notFound');
      const gen = generation;
      await athletesApi.deleteAthlete(athleteId, options?.cancelOpenCombineDay ?? false);
      if (!isCurrent(gen)) return;
      const athletes = get().athletes.filter((a) => a.id !== athleteId);
      const selectedAthleteId = pickSelection(get().selectedAthleteId === athleteId ? null : get().selectedAthleteId, athletes);
      set({
        athletes,
        selectedAthleteId,
        values: without(get().values, athleteId),
        results: without(get().results, athleteId),
      });
      writeSelection(get().parentUserId, selectedAthleteId);
    },
  };
});
