// The read-only link per athlete (G6-C6): whether it is on and since when (GetAthleteShareLink), and the address's
// code while this page session knows it. The server keeps only a SHA-256 of a code (README decision 18), so the code
// exists in the browser only from the moment it is made (CreateAthleteShareLink); it is never written to storage and is
// dropped when the parent signs out or another account signs in. Every action rejects with a SaveError.
import { create } from 'zustand';

import { type ShareLinkStatus, shareLinksApi } from '../api/shareLinks';
import { toSaveError } from '../api/errors';
import type { SaveError } from '../domain/athlete';

import { useAthleteStore } from './AthleteStore';

export interface ShareLinkEntry {
  status: 'loading' | 'ready' | 'error';
  active: boolean;
  /** ISO date-time (UTC) of the working link. */
  createdAt: string | null;
  /** The address's code, only after this session made the link. Never persisted. */
  code: string | null;
  error: SaveError | null;
}

type State = { byAthlete: Record<string, ShareLinkEntry> };

type Actions = {
  /** Reads whether the athlete's link is on (once per athlete unless `force`). */
  load: (athleteId: string, options?: { force?: boolean }) => Promise<void>;
  /** Creates the link. `replace`: a link that is on is turned off and a new one made ("Copy a new link"). Resolves with the code. */
  create: (athleteId: string, replace?: boolean) => Promise<string>;
  /** Turns the link off (idempotent). */
  revoke: (athleteId: string) => Promise<void>;
  reset: () => void;
};

const BLANK: ShareLinkEntry = { status: 'loading', active: false, createdAt: null, code: null, error: null };

export const useShareLinkStore = create<State & Actions>()((set, get) => {
  const patch = (athleteId: string, next: Partial<ShareLinkEntry>) =>
    set((s) => ({ byAthlete: { ...s.byAthlete, [athleteId]: { ...(s.byAthlete[athleteId] ?? BLANK), ...next } } }));
  const inflight = new Map<string, Promise<void>>();

  return {
    byAthlete: {},

    load: (athleteId, options = {}) => {
      const entry = get().byAthlete[athleteId];
      if (!options.force && entry && entry.status === 'ready') return Promise.resolve();
      const pending = inflight.get(athleteId);
      if (pending) return pending;
      if (!entry || entry.status === 'error') patch(athleteId, { status: 'loading', error: null });
      const request = shareLinksApi.getStatus(athleteId)
        .then((s: ShareLinkStatus) => {
          const code = s.active ? get().byAthlete[athleteId]?.code ?? null : null;
          patch(athleteId, { status: 'ready', active: s.active, createdAt: s.createdAt, code, error: null });
        })
        .catch((error: unknown) => {
          const e = toSaveError(error);
          patch(athleteId, { status: get().byAthlete[athleteId]?.status === 'ready' ? 'ready' : 'error', error: e });
          throw e;
        })
        .finally(() => { inflight.delete(athleteId); });
      inflight.set(athleteId, request);
      return request;
    },

    create: async (athleteId, replace = false) => {
      try {
        const link = await shareLinksApi.create(athleteId, replace);
        patch(athleteId, { status: 'ready', active: true, createdAt: link.createdAt, code: link.code, error: null });
        return link.code;
      } catch (error) {
        const e = toSaveError(error);
        patch(athleteId, { error: e });
        throw e;
      }
    },

    revoke: async (athleteId) => {
      try {
        await shareLinksApi.revoke(athleteId);
        patch(athleteId, { status: 'ready', active: false, createdAt: null, code: null, error: null });
      } catch (error) {
        const e = toSaveError(error);
        patch(athleteId, { error: e });
        throw e;
      }
    },

    reset: () => { inflight.clear(); set({ byAthlete: {} }); },
  };
});

/** One athlete's entry (a loading placeholder until the first answer). */
export function useShareLink(athleteId: string): ShareLinkEntry {
  return useShareLinkStore((s) => s.byAthlete[athleteId]) ?? BLANK;
}

// A different parent (or none) means a different set of links.
useAthleteStore.subscribe((state, previous) => {
  if (state.sessionKey !== previous.sessionKey) useShareLinkStore.getState().reset();
});
