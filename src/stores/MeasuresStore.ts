// The measure list, GetAvailableMeasures({ includeFacility: true }), loaded once per session (01-base B3b item 5).
// G1's Scorecard and G2's standings read the same cached list; the measure helpers (labels, units, icons) use it.
import { useEffect } from 'react';
import { create } from 'zustand';

import { coreApi, type Measure } from '../api/core';
import { toSaveError } from '../api/errors';
import type { SaveError } from '../domain/athlete';

type State = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  measures: Measure[];
  error: SaveError | null;
};

type Actions = {
  /** Loads the list unless it is loaded or loading; resolves with it. Rejects with a SaveError on failure. */
  ensureLoaded: () => Promise<Measure[]>;
  /** Loads again after a failure. */
  retry: () => Promise<Measure[]>;
  reset: () => void;
};

export type MeasuresStore = State & Actions;

let inFlight: Promise<Measure[]> | null = null;

export const useMeasuresStore = create<MeasuresStore>()((set, get) => {
  const load = (): Promise<Measure[]> => {
    if (inFlight) return inFlight;
    set({ status: 'loading', error: null });
    const request = coreApi.getAvailableMeasures({ includeFacility: true })
      .then((measures) => {
        if (inFlight === request) set({ status: 'ready', measures, error: null });
        return measures;
      })
      .catch((error: unknown) => {
        const e = toSaveError(error);
        if (inFlight === request) set({ status: 'error', error: e });
        throw e;
      })
      .finally(() => {
        if (inFlight === request) inFlight = null;
      });
    inFlight = request;
    return request;
  };

  return {
    status: 'idle',
    measures: [],
    error: null,
    ensureLoaded: () => (get().status === 'ready' ? Promise.resolve(get().measures) : load()),
    retry: () => load(),
    reset: () => {
      inFlight = null;
      set({ status: 'idle', measures: [], error: null });
    },
  };
});

const retryMeasures = (): void => {
  useMeasuresStore.getState().retry().catch(() => undefined);
};

/** The cached measure list; starts loading on first use. */
export function useMeasures(): Pick<State, 'status' | 'measures' | 'error'> & { retry: () => void } {
  const status = useMeasuresStore((s) => s.status);
  const measures = useMeasuresStore((s) => s.measures);
  const error = useMeasuresStore((s) => s.error);
  useEffect(() => {
    if (status === 'idle') useMeasuresStore.getState().ensureLoaded().catch(() => undefined);
  }, [status]);
  return { status, measures, error, retry: retryMeasures };
}
