// The signed-in parent's Combine Day requests (G5-C8). Loaded once per session (the first page that needs a status
// asks), refetched after each action and when a Combine Day notification arrives (G5-C4's onNewNotifications, wired
// in CombineDaySync). A failed refresh keeps the last list and says so (`error`), so pages show it with Retry.
import { create } from 'zustand';

import { toSaveError } from '../api/errors';
import type { SaveError } from '../domain/athlete';
import { now } from '../domain/clock';
import type { CombineDayRequest, CreateRequestInput, Day, ParentReason } from '../features/combine-day/types';
import { combineDayService } from '../services/combine-day-service/CombineDayService';

import { useAthleteStore } from './AthleteStore';

export type CombineDayLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

type State = {
  /** The session the list belongs to (AthleteStore's sessionKey); null when nobody is signed in as a parent. */
  sessionKey: string | null;
  requests: CombineDayRequest[];
  /** 'error': the first load failed (no list). With a list, a failed refresh keeps 'ready' and sets `error`. */
  status: CombineDayLoadStatus;
  error: SaveError | null;
  /** Minutes since 1970, moved on once a minute while a list is loaded: the status hooks re-read the clock with it. */
  minute: number;
};

type Actions = {
  /** Loads the list once for this session (a new session drops the old one first). Never rejects. */
  ensureLoaded: (sessionKey: string | null) => void;
  /** Fetches the list now. Never rejects: a failure sets `error`. */
  load: () => Promise<void>;
  /** CreateCombineDayRequest; rejects with a SaveError (the form shows it). The list is refetched after. */
  create: (input: CreateRequestInput) => Promise<CombineDayRequest>;
  askReschedule: (requestId: string, ticketIds: string[], preferredDays?: Day[]) => Promise<CombineDayRequest>;
  cancel: (requestId: string, ticketIds: string[], reason?: ParentReason) => Promise<CombineDayRequest>;
  reset: () => void;
};

const minuteNow = () => Math.floor(now().getTime() / 60_000);

const empty = (): State => ({ sessionKey: null, requests: [], status: 'idle', error: null, minute: minuteNow() });

let generation = 0;
let inFlight: Promise<void> | null = null;
let ticker: ReturnType<typeof setInterval> | null = null;

function stopTicker() {
  if (ticker) clearInterval(ticker);
  ticker = null;
}

export const useCombineDayStore = create<State & Actions>()((set, get) => {
  const startTicker = () => {
    if (ticker || typeof setInterval === 'undefined') return;
    ticker = setInterval(() => set({ minute: minuteNow() }), 60_000);
  };

  /** Puts an action's answer into the list at once, before the refetch confirms it. */
  const merge = (request: CombineDayRequest) => {
    const rest = get().requests.filter((r) => r.id !== request.id);
    set({ requests: [request, ...rest].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) });
  };

  const afterAction = (request: CombineDayRequest) => {
    merge(request);
    // The athlete list carries `openCombineDayRequestOn` (delete warnings), so it follows the change.
    void useAthleteStore.getState().loadAthletes({ quiet: true });
    // An answer already on its way may predate this change: wait for it, then ask again.
    void (inFlight ?? Promise.resolve()).then(() => get().load());
    return request;
  };

  return {
    ...empty(),

    ensureLoaded: (sessionKey) => {
      const state = get();
      if (sessionKey !== state.sessionKey) {
        generation += 1;
        inFlight = null;
        stopTicker();
        set({ ...empty(), sessionKey });
      }
      if (sessionKey && get().status === 'idle') void get().load();
    },

    load: () => {
      if (!get().sessionKey) return Promise.resolve();
      if (inFlight) return inFlight;
      const gen = generation;
      if (get().status !== 'ready') set({ status: 'loading' });
      const run = combineDayService.getRequests()
        .then((requests) => {
          if (gen !== generation) return;
          set({ requests, status: 'ready', error: null, minute: minuteNow() });
          startTicker();
        })
        .catch((error: unknown) => {
          if (gen !== generation) return;
          const kept = get().status === 'ready' || get().requests.length > 0;
          set({ status: kept ? 'ready' : 'error', error: toSaveError(error) });
        })
        .finally(() => {
          if (gen === generation) inFlight = null;
        });
      inFlight = run;
      return run;
    },

    create: async (input) => afterAction(await combineDayService.create(input)),
    askReschedule: async (requestId, ticketIds, preferredDays) => afterAction(await combineDayService.askReschedule(requestId, ticketIds, preferredDays)),
    cancel: async (requestId, ticketIds, reason) => afterAction(await combineDayService.cancel(requestId, ticketIds, reason)),

    reset: () => {
      generation += 1;
      inFlight = null;
      stopTicker();
      set(empty());
    },
  };
});

// Signing out (or another account signing in) drops the list: the store follows AthleteStore's session.
let lastSession: string | null = useAthleteStore.getState().sessionKey;
useAthleteStore.subscribe((s) => {
  if (s.sessionKey === lastSession) return;
  lastSession = s.sessionKey;
  if (useCombineDayStore.getState().sessionKey !== s.sessionKey) useCombineDayStore.getState().reset();
});
