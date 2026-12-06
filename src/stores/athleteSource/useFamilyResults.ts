import { useEffect, useMemo } from 'react';

import type { AthleteResults, AthleteView, Play, SourceStatus } from '../../domain/athlete';
import { toAthleteView } from '../../domain/athleteView';
import { now } from '../../domain/clock';
import type { SportCatalogue } from '../../domain/sports/catalogue';
import { withRanking } from '../../domain/sports/ranking';
import { useAccountKind } from '../../hooks/useAccountKind';
import { useAthleteStore, type LatestValues } from '../AthleteStore';
import { useSportCatalog } from '../SportCatalogStore';

import { useInjectedAthleteSource } from './context';

export interface FamilyResults {
  /** Every athlete of the signed-in parent, the current one included, in family order (createdAt, then id). */
  athletes: AthleteView[];
  /**
   * Results of the athletes evaluated so far; cards fill in as they arrive. Each carries B4's ranked rows once the
   * catalogue is loaded (until then rows [] and total null, and status is 'loading').
   */
  resultsById: Record<string, AthleteResults>;
  latestById: Record<string, LatestValues>;
  /** 'loading' while the list or any athlete's values or results are loading; 'error' if any failed. */
  status: SourceStatus;
}

// The ranked results per evaluation, so an athlete's entry keeps its identity while nothing of theirs changed.
const rankedCache = new WeakMap<AthleteResults, { catalogue: SportCatalogue | null; plays: Play[]; ranked: AthleteResults }>();

function rankedOnce(data: AthleteResults, catalogue: SportCatalogue | null, plays: Play[]): AthleteResults {
  const hit = rankedCache.get(data);
  if (hit && hit.catalogue === catalogue && hit.plays === plays) return hit.ranked;
  const ranked = withRanking(data, catalogue, plays);
  rankedCache.set(data, { catalogue, plays, ranked });
  return ranked;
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
  const { catalogue } = useSportCatalog(active);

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
    let anyLoading = listStatus !== 'ready' || (athletes.length > 0 && !catalogue);
    for (const a of athletes) {
      const r = results[a.id];
      const v = values[a.id];
      if (r?.data) resultsById[a.id] = rankedOnce(r.data, catalogue, a.plays);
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
  }, [active, listStatus, athletes, values, results, catalogue]);
}
