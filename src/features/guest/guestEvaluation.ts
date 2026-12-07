// The guest card's evaluation (G6-C3): the stateless EvaluateComputations with the card's values plus age and gender
// from the profile. One shared store, so every page that reads the guest source asks once per distinct card, and a
// save awaits the same answer the page then shows. Nothing here calls an athlete command.
import { create } from 'zustand';

import { coreApi } from '../../api/core';
import { toSaveError } from '../../api/errors';
import type { AthleteResults, SaveError, SportResult } from '../../domain/athlete';
import { EMPTY_METRICS } from '../../domain/athlete';

/** The one metric a guest sees for real. BMI and BMI at 18 stay for signed-in parents (README decisions). */
export const GUEST_METRIC = 'height_at_18';

export interface GuestEvaluation {
  sports: SportResult[];
  /** Null when the metric isn't open to guests (yet), the formula gave no number, or the call failed. */
  heightAt18: number | null;
}

/** The raw answers for these values: all sport entries, and the projected height when the server allows it. */
export async function evaluateStateless(values: Record<string, string>): Promise<GuestEvaluation> {
  const sportsCall = coreApi.evaluateComputations('Sport', values);
  // A failed metric is not a failed evaluation: the height card shows its sample state, without an error.
  const metricCall = coreApi.evaluateComputations('Metric', values, [GUEST_METRIC]).catch((): [] => []);
  const [sports, metrics] = await Promise.all([sportsCall, metricCall]);
  return {
    sports: sports.map((s) => ({ name: s.name, result: s.result })),
    heightAt18: metrics.find((m) => m.name === GUEST_METRIC)?.result ?? null,
  };
}

/** The raw answers as AthleteResults (B4's ranked rows are added by withRanking). */
export function toGuestResults(data: GuestEvaluation | null, sharpness: number, ageOutOfRange: boolean): AthleteResults {
  return {
    sports: data?.sports ?? [],
    metrics: { ...EMPTY_METRICS, height_at_18: data?.heightAt18 ?? null },
    sharpness,
    profileWarnings: ageOutOfRange ? ['ageOutOfRange'] : [],
    rows: [],
    total: null,
  };
}

/** A stable text for a set of values: the same values always give the same key. */
export function valuesKey(values: Record<string, string>): string {
  return JSON.stringify(Object.entries(values).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

type State = {
  /** The values last asked for. */
  key: string | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** The last good answer and the key it belongs to (kept while the next one is worked out). */
  data: GuestEvaluation | null;
  dataKey: string | null;
  error: SaveError | null;
};

type Actions = {
  /** Evaluates these values; resolves with the answer, rejects with a SaveError. The same values share one call. */
  run: (values: Record<string, string>, options?: { force?: boolean }) => Promise<GuestEvaluation>;
  reset: () => void;
};

const inflight = new Map<string, Promise<GuestEvaluation>>();

export const useGuestEvaluationStore = create<State & Actions>()((set, get) => ({
  key: null,
  status: 'idle',
  data: null,
  dataKey: null,
  error: null,
  run: (values, options = {}) => {
    const key = valuesKey(values);
    const s = get();
    if (!options.force) {
      if (s.dataKey === key && s.data) return Promise.resolve(s.data);
      const pending = inflight.get(key);
      if (pending) return pending;
    }
    set({ key, status: 'loading', error: null });
    const call = evaluateStateless(values)
      .then((data) => {
        if (get().key === key) set({ status: 'ready', data, dataKey: key, error: null });
        return data;
      })
      .catch((e: unknown) => {
        const error = toSaveError(e);
        if (get().key === key) set({ status: 'error', error });
        throw error;
      })
      .finally(() => {
        if (inflight.get(key) === call) inflight.delete(key);
      });
    inflight.set(key, call);
    return call;
  },
  reset: () => {
    inflight.clear();
    set({ key: null, status: 'idle', data: null, dataKey: null, error: null });
  },
}));
