// One Family card's data (G4-C5), from B3b's useFamilyResults() only (never AthleteStore): G1-C2's scorecard model
// for the patches, home boxes and Combine Day phase; B4's ranked rows for "No. 1 so far" and the played sport's rank;
// GetAthletes' summary for the sharpness and the last height. Cards fill in as each athlete's data arrives.
import { useMemo } from 'react';

import type { PatchLetter, PatchState } from '../../components/vh';
import type { AthleteView, RankedSportRow, SourceStatus } from '../../domain/athlete';
import { now } from '../../domain/clock';
import { isRanked, rankOf, topSports } from '../../domain/sports/ranking';
import { useMeasureHelpers } from '../../hooks/useMeasureHelpers';
import type { FamilyResults } from '../../stores/athleteSource';
import { useCombineDayStatus } from '../combine-day/combineDayStatus';
import { buildScorecard } from '../scorecard/model';
import { usePendingStampsFor } from '../scorecard/pendingStampsStore';

import { nextStep, type NextStep } from './nextStep';

export interface AthleteCardModel {
  athlete: AthleteView & { name: string };
  /** 'loading' until the athlete's values, results and the measure list are in; 'error' when values or results failed. */
  status: SourceStatus;
  /** Null until the values and the measure list are in. */
  patches: Partial<Record<PatchLetter, PatchState>> | null;
  /** GetAthletes.latest.sharpness (the evaluation's once it has run). */
  sharpness: number;
  /** Points the home boxes can reach (the ruler's Combine Day zone starts there). */
  homeMax: number;
  /** "No. 1 so far": null while not ranked (README decision 15) or without results. */
  no1: RankedSportRow | null;
  /** The first sport the athlete plays, with its rank "of {total}" (rank null while not ranked). Null with no plays. */
  played: { key: string; rank: number | null; total: number | null } | null;
  /** Null until the values and the measure list are in. */
  next: NextStep | null;
  /** The evaluation failed: the card shows "Couldn’t load the standings." instead of No. 1 and the rank. */
  standingsFailed: boolean;
}

export function useAthleteCard(athlete: AthleteView, family: FamilyResults): AthleteCardModel {
  const { id } = athlete;
  const helpers = useMeasureHelpers();
  const combineDayStatus = useCombineDayStatus(id);
  // Stamps kept on this device until they save (G1-C6): the card's patches agree with the scorecard's.
  const pending = usePendingStampsFor(id);
  const latest = family.latestById[id];
  const results = family.resultsById[id] ?? null;
  const summary = family.summaryById[id];
  const status = family.statusById[id] ?? 'loading';
  const { measures } = helpers;
  const measuresReady = helpers.status === 'ready';
  const remeasureAfterDays = family.remeasureAfterDays;

  return useMemo<AthleteCardModel>(() => {
    const today = now();
    const model = latest && measuresReady
      ? buildScorecard({ measures, latest, athlete, results, combineDayStatus, pending, today })
      : null;
    const rows = results?.rows ?? [];
    const ranked = isRanked(rows);
    const firstPlay = athlete.plays[0]?.sport ?? null;
    return {
      athlete: { ...athlete, name: athlete.name ?? '' },
      status: status === 'ready' && !measuresReady ? 'loading' : status,
      patches: model ? Object.fromEntries(model.events.map((e) => [e.letter, e.patch])) : null,
      sharpness: summary?.sharpness ?? results?.sharpness ?? 0,
      homeMax: model?.homeMax ?? 65,
      no1: ranked ? topSports(rows, 1)[0] ?? null : null,
      played: firstPlay ? { key: firstPlay, rank: ranked ? rankOf(rows, firstPlay) : null, total: results?.total ?? null } : null,
      next: model ? nextStep({ model, lastHeightOn: summary?.lastHeightOn ?? null, remeasureAfterDays, today }) : null,
      standingsFailed: status === 'error' && !results,
    };
  }, [athlete, latest, results, summary, status, measures, measuresReady, combineDayStatus, pending, remeasureAfterDays]);
}
