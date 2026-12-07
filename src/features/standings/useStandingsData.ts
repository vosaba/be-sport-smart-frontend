// The Standings page's only data entry point (G2-C3). It reads the current athlete through useCurrentAthlete() (B3b's
// AthleteSource: signed-in, guest and shared alike; it never looks at `kind`), the measure list G1's Scorecard uses,
// and B4's catalogue with C2's sport profiles. C4 (sport detail), C5 (compare) and G6 (guest, shared link) read the
// same object, so nothing is fetched or worked out twice.
import { useCallback, useMemo } from 'react';

import type { Measure } from '../../api/core';
import type {
  AthleteSource, AthleteView, LatestValue, ProfileWarning, RankedSportRow,
} from '../../domain/athlete';
import { now } from '../../domain/clock';
import type { CatalogueEntry, SportUse } from '../../domain/sports/catalogue';
import { isRanked } from '../../domain/sports/ranking';
import { useMeasureHelpers } from '../../hooks/useMeasureHelpers';
import { useCurrentAthlete } from '../../stores/athleteSource';
import { useSportProfiles } from '../../stores/SportCatalogStore';
import { buildScorecard } from '../scorecard/model';

/**
 * ranked: rows with ranks. notRanked: README decision 15, every result the same (no ranks, no tiers).
 * noScores: no sport has a score at all. Null while there are no rows to judge.
 */
export type StandingsRanking = 'ranked' | 'notRanked' | 'noScores';

/** G1-C2's box counts (buildScorecard), never worked out a second time here. */
export interface StandingsBoxes {
  /** "home boxes: up to {homeMax}". */
  homeMax: number;
  /** Boxes with a value, profile age and gender included: "Built from {filled} boxes". */
  filled: number;
  /** Home boxes with no value and no notation (profile boxes never). The low-sharpness note shows while > 0. */
  open: number;
  /** A timed event has no coach value yet: "sharper after Combine Day". */
  facilityOpen: boolean;
}

export interface StandingsData {
  /** The source itself, for C4's and C5's actions (save, athleteId, readOnly). */
  source: AthleteSource;
  athlete: AthleteView | null;
  /** B4's 33 ranked rows (rank order, Unknown rows last); [] until the results and the catalogue are in. */
  rows: RankedSportRow[];
  /** The catalogue's length ("of 33"); null until known. Never hard-coded. */
  total: number | null;
  latest: Record<string, LatestValue>;
  /** GetAvailableMeasures({ includeFacility: true }), in its order. */
  measures: Measure[];
  /** B2's sharpness, 0 to 100; null before the results arrive. */
  sharpness: number | null;
  profileWarnings: ProfileWarning[];
  /** loading: no answer yet. error: the results, the measure list or the catalogue failed (rows may still be there). */
  status: 'loading' | 'ready' | 'error';
  ranking: StandingsRanking | null;
  boxes: StandingsBoxes;
  /** C2: false while the server is still working out what each sport uses ("What counts most" shows "—"). */
  profilesReady: boolean;
  /** C2: a sport's or position's two "what counts most" measures (measured boxes only, decision 17). */
  countsMostFor: (key: string) => string[];
  /** C2: what a sport or position uses, by level; null while not profiled. */
  usesFor: (key: string) => SportUse[] | null;
  /** C2: the measures it doesn't use, in measure order. */
  notUsedFor: (key: string) => string[];
  /** B4: the measures evaluation requires (Unknown rows' "Needs …"). */
  requiresFor: (key: string) => string[];
  /** B4: a sport or position slug → the catalogue entry; null when unknown or the catalogue isn't loaded. */
  bySlug: (slug: string) => CatalogueEntry | null;
  /** True once the catalogue is loaded, so an unknown slug can be told apart from "not loaded yet". */
  catalogueLoaded: boolean;
  /** A measure's short label ("Wing span"). */
  label: (measure: string) => string;
  /** A timed event measured by a coach at Combine Day. */
  atFacility: (measure: string) => boolean;
  /** Tries again: the results (source.refresh), and the measure list or the catalogue when they failed. */
  retry: () => void;
}

export function useStandingsData(): StandingsData {
  const source = useCurrentAthlete();
  const profiles = useSportProfiles();
  const helpers = useMeasureHelpers();
  const { measures, label } = helpers;

  const model = useMemo(() => buildScorecard({
    measures, latest: source.latest, athlete: source.athlete, results: source.results, today: now(),
  }), [measures, source.latest, source.athlete, source.results]);

  const results = source.results;
  const rows = useMemo(() => results?.rows ?? [], [results]);
  const total = results?.total ?? profiles.total;

  // The catalogue failed (it keeps retrying in the background; the error stays set while a retry is out).
  const catalogueFailed = profiles.catalogue === null && profiles.error !== null;
  let status: StandingsData['status'];
  if (source.status === 'error' || helpers.status === 'error' || catalogueFailed) status = 'error';
  else if (source.status === 'loading' || helpers.status !== 'ready' || results === null || results.total === null) status = 'loading';
  else status = 'ready';

  let ranking: StandingsRanking | null = null;
  if (rows.length > 0) {
    if (isRanked(rows)) ranking = 'ranked';
    else ranking = rows.some((r) => r.score !== null) ? 'notRanked' : 'noScores';
  }

  const facilityNames = useMemo(() => new Set(measures.filter((m) => m.atFacility).map((m) => m.name)), [measures]);
  const atFacility = useCallback((measure: string) => facilityNames.has(measure), [facilityNames]);

  const { refresh } = source;
  const measuresFailed = helpers.status === 'error';
  const retryMeasures = helpers.retry;
  const retryCatalogue = profiles.retry;
  const catalogueMissing = profiles.catalogue === null;
  const retry = useCallback(() => {
    if (measuresFailed) retryMeasures();
    if (catalogueMissing) retryCatalogue();
    refresh().catch(() => undefined);
  }, [measuresFailed, retryMeasures, catalogueMissing, retryCatalogue, refresh]);

  return {
    source,
    athlete: source.athlete,
    rows,
    total,
    latest: source.latest,
    measures,
    sharpness: results?.sharpness ?? null,
    profileWarnings: results?.profileWarnings ?? [],
    status,
    ranking,
    boxes: { homeMax: model.homeMax, filled: model.filledCount, open: model.homeBoxesLeft, facilityOpen: model.facilityOpenCount > 0 },
    profilesReady: profiles.profilesReady,
    countsMostFor: profiles.countsMostFor,
    usesFor: profiles.usesFor,
    notUsedFor: profiles.notUsedFor,
    requiresFor: profiles.requiresFor,
    bySlug: profiles.bySlug,
    catalogueLoaded: profiles.catalogue !== null,
    label,
    atFacility,
    retry,
  };
}
