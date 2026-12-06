// The sport detail's data (G2-C4), from what the Standings page already holds (useStandingsData: the current athlete
// through useCurrentAthlete(), the measure list, B4's catalogue with C2's profiles), plus G5's Combine Day status
// (a stub until G5-C8), G1's box model for each measure's state, and siblings only through useFamilyResults().
import { useCallback, useMemo } from 'react';

import type { AthleteResults, AthleteView, RankedSportRow } from '../../domain/athlete';
import { now } from '../../domain/clock';
import { sharedWith, type SharedWithEntry } from '../../domain/hints';
import type { CatalogueEntry } from '../../domain/sports/catalogue';
import { sportVerdict, type SportVerdict } from '../../domain/sportVerdict';
import type { Translate } from '../../domain/translate';
import { useSportName } from '../../hooks/useSportName';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { useFamilyResults } from '../../stores/athleteSource';
import { type CombineDayStatus, useCombineDayStatus } from '../combine-day/combineDayStatus';
import { buildScorecard, type ScorecardModel } from '../scorecard/model';
import { usePendingStampsFor } from '../scorecard/pendingStampsStore';
import type { StandingsData } from '../standings/useStandingsData';

import { type CombineDayBlock, combineDayBlock, type UsesModel, usesModel } from './sportDetailModel';

/** The static namespace's `t`, as the pure copy helpers take it. */
export function useT(): Translate {
  const { t } = useStaticTranslation();
  return useCallback((key, options) => t(key, options ?? {}) as string, [t]);
}

export interface SportDetailModel {
  entry: CatalogueEntry;
  /** "Volleyball". */
  sportName: string;
  /** B4's row for this sport; null until the results are in. */
  row: RankedSportRow | null;
  athlete: AthleteView | null;
  total: number | null;
  verdict: SportVerdict | null;
  /** Other athletes with this sport in their top 5 too (README decision 5); [] for guests, the shared link and one athlete. */
  shared: SharedWithEntry<AthleteView>[];
  uses: UsesModel;
  /** G1's box model: each measure's state on the card (profile, stamped, Not sure, at a facility, requested…). */
  card: ScorecardModel;
  combineDay: CombineDayBlock | null;
  combineDayStatus: CombineDayStatus;
}

export function useSportDetail(data: StandingsData, entry: CatalogueEntry, combineDayOverride?: CombineDayStatus): SportDetailModel {
  const t = useT();
  const { sportName } = useSportName();
  const { source, athlete, rows, latest, measures, profilesReady, profileWarnings } = data;
  const key = entry.sport.key;
  const name = sportName(key);
  const row = useMemo(() => rows.find((r) => r.key === key) ?? null, [rows, key]);

  const stubStatus = useCombineDayStatus(source.athleteId);
  const combineDayStatus = combineDayOverride ?? stubStatus;
  const queued = usePendingStampsFor(source.kind === 'signedIn' ? source.athleteId : null);
  const card = useMemo(() => buildScorecard({
    measures, latest, athlete: source.athlete, results: source.results, combineDayStatus, pending: queued, today: now(),
  }), [measures, latest, source.athlete, source.results, combineDayStatus, queued]);

  const uses = data.usesFor(key);
  const requires = data.requiresFor(key);
  const verdict = useMemo(() => (row ? sportVerdict({
    name: athlete?.name ?? null,
    gender: athlete?.gender ?? null,
    sport: name,
    played: row.played,
    score: row.score,
    rank: row.rank,
    tier: row.tier,
    uses,
    profilesReady,
    requires,
    measures,
    latest,
    profileWarnings,
    label: data.label,
  }, t) : null), [row, athlete, name, uses, profilesReady, requires, measures, latest, profileWarnings, data.label, t]);

  const family = useFamilyResults();
  const shared = useMemo(() => {
    const id = source.athleteId;
    if (!id || family.athletes.length < 2) return [];
    // The current athlete's own results come from the source (the same ones the page draws).
    const results: Record<string, AthleteResults | undefined> = { ...family.resultsById, [id]: source.results ?? undefined };
    return sharedWith(id, key, family.athletes, results);
  }, [source.athleteId, source.results, family.athletes, family.resultsById, key]);

  const usesView = useMemo(() => usesModel({ uses, profilesReady, requires, notUsed: data.notUsedFor(key), measures }), [uses, profilesReady, requires, data, key, measures]);
  const block = useMemo(() => combineDayBlock(verdict?.combineDayPending ?? false, measures, latest, card.combineDay, combineDayStatus),
    [verdict, measures, latest, card.combineDay, combineDayStatus]);

  return {
    entry, sportName: name, row, athlete, total: data.total, verdict, shared, uses: usesView, card, combineDay: block, combineDayStatus,
  };
}
