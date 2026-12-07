// The Scorecard's data (G1-C4): the current athlete's source, B3b's measure list and G5's Combine Day status, turned
// into C2's model, plus what the band needs to know about the standings.
import { useMemo } from 'react';

import type { AthleteSource } from '../../domain/athlete';
import { now } from '../../domain/clock';
import { isRanked } from '../../domain/sports/ranking';
import { useMeasureHelpers } from '../../hooks/useMeasureHelpers';
import { useCombineDayStatus } from '../combine-day/combineDayStatus';

import type { BoardState } from './boardCopy';
import { useOpenSlipMeasure } from './entrySlipStore';
import { buildScorecard, type ScorecardModel } from './model';
import { usePendingStampsFor } from './pendingStampsStore';

export interface ScorecardData {
  model: ScorecardModel;
  /** 'loading' until both the source and the measure list are there. */
  status: 'loading' | 'ready' | 'measuresFailed' | 'valuesFailed';
  board: BoardState;
  label: (measure: string) => string;
  retryMeasures: () => void;
}

/** Why the band has no tiles, or 'ranked'. */
export function boardState(source: Pick<AthleteSource, 'status' | 'results'>): BoardState {
  const results = source.results;
  if (!results) return source.status === 'error' ? 'failed' : 'empty';
  if (isRanked(results.rows)) return 'ranked';
  return results.rows.length > 0 ? 'notRanked' : 'empty';
}

export function useScorecardData(source: AthleteSource): ScorecardData {
  const helpers = useMeasureHelpers();
  const combineDayStatus = useCombineDayStatus(source.athleteId);
  const active = useOpenSlipMeasure(source.athleteId);
  // Stamps kept on this device until they save (G1-C6): only the signed-in source queues.
  const queued = usePendingStampsFor(source.kind === 'signedIn' ? source.athleteId : null);
  const { measures } = helpers;

  const model = useMemo(() => buildScorecard({
    measures,
    latest: source.latest,
    athlete: source.athlete,
    results: source.results,
    combineDayStatus,
    pending: queued,
    active,
    today: now(),
    guest: source.kind === 'guest',
  }), [measures, source.kind, source.latest, source.athlete, source.results, combineDayStatus, queued, active]);

  // Values failed when the source answered with an error and holds no values at all (profile values come with them).
  const valuesFailed = source.status === 'error' && Object.keys(source.latest).length === 0;
  let status: ScorecardData['status'];
  if (helpers.status === 'error') status = 'measuresFailed';
  else if (valuesFailed) status = 'valuesFailed';
  else if (source.status === 'loading' || helpers.status !== 'ready') status = 'loading';
  else status = 'ready';

  return { model, status, board: boardState(source), label: helpers.label, retryMeasures: helpers.retry };
}
