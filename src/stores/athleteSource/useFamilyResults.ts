import { useEffect, useMemo } from 'react';

import {
  type AthleteLatestSummary, type AthleteResults, type AthleteView, DEFAULT_REMEASURE_AFTER_DAYS, type Play, type SourceStatus,
} from '../../domain/athlete';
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
  /**
   * GetAthletes' per-athlete `latest` (sharpness, lastHeightOn, openCombineDayRequestOn), for every athlete in the
   * list: it arrives with the list, before any evaluation (G4-C5's Family cards).
   */
  summaryById: Record<string, AthleteLatestSummary>;
  /** Per athlete: 'loading' until both values and results are in, 'error' when either failed (the others still render). */
  statusById: Record<string, SourceStatus>;
  /** GetAthletes alone. 'error' is the Retry state, never "no athletes" (01-base B3b.5). */
  listStatus: SourceStatus;
  /** GetAthletes.remeasureAfterDays (the "Measure again" next step). */
  remeasureAfterDays: number;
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

const EMPTY: FamilyResults = Object.freeze({
  athletes: [], resultsById: {}, latestById: {}, summaryById: {}, statusById: {}, listStatus: 'ready',
  remeasureAfterDays: DEFAULT_REMEASURE_AFTER_DAYS, status: 'ready',
}) as FamilyResults;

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
  const remeasureAfterDays = useAthleteStore((s) => s.remeasureAfterDays);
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
    const summaryById: Record<string, AthleteLatestSummary> = {};
    const statusById: Record<string, SourceStatus> = {};
    let anyError = listStatus === 'error';
    let anyLoading = listStatus !== 'ready' || (athletes.length > 0 && !catalogue);
    for (const a of athletes) {
      const r = results[a.id];
      const v = values[a.id];
      if (r?.data) resultsById[a.id] = rankedOnce(r.data, catalogue, a.plays);
      if (v?.data) latestById[a.id] = v.data;
      summaryById[a.id] = a.latest;
      const failed = r?.status === 'error' || v?.status === 'error';
      const loading = !r || !v || r.status === 'loading' || v.status === 'loading' || !catalogue;
      statusById[a.id] = failed ? 'error' : loading ? 'loading' : 'ready';
      if (failed) anyError = true;
      if (loading) anyLoading = true;
    }
    return {
      athletes: athletes.map((a) => toAthleteView(a, today)),
      resultsById,
      latestById,
      summaryById,
      statusById,
      listStatus: listStatus === 'error' ? 'error' : listStatus === 'ready' ? 'ready' : 'loading',
      remeasureAfterDays,
      status: anyError ? 'error' : anyLoading ? 'loading' : 'ready',
    };
  }, [active, listStatus, athletes, values, results, catalogue, remeasureAfterDays]);
}
