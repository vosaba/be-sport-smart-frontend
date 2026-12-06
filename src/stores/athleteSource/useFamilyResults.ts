import { useEffect, useMemo } from 'react';

import type { AthleteResults, AthleteView, SourceStatus } from '../../domain/athlete';
import { toAthleteView } from '../../domain/athleteView';
import { now } from '../../domain/clock';
import { useAccountKind } from '../../hooks/useAccountKind';
import { useAthleteStore, type LatestValues } from '../AthleteStore';

import { useInjectedAthleteSource } from './context';

export interface FamilyResults {
  /** Every athlete of the signed-in parent, the current one included, in family order (createdAt, then id). */
  athletes: AthleteView[];
  /** Results of the athletes evaluated so far; cards fill in as they arrive. */
  resultsById: Record<string, AthleteResults>;
  latestById: Record<string, LatestValues>;
  /** 'loading' while the list or any athlete's values or results are loading; 'error' if any failed. */
  status: SourceStatus;
}

const EMPTY: FamilyResults = Object.freeze({ athletes: [], resultsById: {}, latestById: {}, status: 'ready' }) as FamilyResults;

/**
 * Siblings' data, the only way pages read it (G2's sharedWith, G4's hints and Family page). Starts the evaluations
 * that are not cached yet. Empty for guests and the shared link.
 */
export function useFamilyResults(): FamilyResults {
  const injected = useInjectedAthleteSource();
  const account = useAccountKind();
  const active = !injected && account === 'parent';

  const listStatus = useAthleteStore((s) => s.status);
  const athletes = useAthleteStore((s) => s.athletes);
  const values = useAthleteStore((s) => s.values);
  const results = useAthleteStore((s) => s.results);

  useEffect(() => {
    if (!active) return;
    const store = useAthleteStore.getState();
    for (const a of athletes) {
      if (!values[a.id]) store.ensureValues(a.id).catch(() => undefined);
      if (!results[a.id]) store.ensureResults(a.id).catch(() => undefined);
    }
  }, [active, athletes, values, results]);

  return useMemo<FamilyResults>(() => {
    if (!active) return EMPTY;
    const today = now();
    const resultsById: Record<string, AthleteResults> = {};
    const latestById: Record<string, LatestValues> = {};
    let anyError = listStatus === 'error';
    let anyLoading = listStatus !== 'ready';
    for (const a of athletes) {
      const r = results[a.id];
      const v = values[a.id];
      if (r?.data) resultsById[a.id] = r.data;
      if (v?.data) latestById[a.id] = v.data;
      if (r?.status === 'error' || v?.status === 'error') anyError = true;
      if (!r || !v || r.status === 'loading' || v.status === 'loading') anyLoading = true;
    }
    return {
      athletes: athletes.map((a) => toAthleteView(a, today)),
      resultsById,
      latestById,
      status: anyError ? 'error' : anyLoading ? 'loading' : 'ready',
    };
  }, [active, listStatus, athletes, values, results]);
}
