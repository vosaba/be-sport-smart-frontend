// The Combine Day phase of event T, computed once from G5's status and the athlete's latest values (G1-C2). The
// Scorecard (G1-C4, C5) and G4's Family next step word every phase from it; C4 holds the copy table.
import type { LatestValue } from '../../domain/athlete';
import { NO_COMBINE_DAY, type CombineDayStatus } from '../combine-day/combineDayStatus';

export type CombineDayPhase = 'none' | 'requested' | 'booked' | 'resultsPending' | 'results';

export type CombineDayPhaseInfo = {
  phase: CombineDayPhase;
  /** YYYY-MM-DD the copy shows: requestedOn, scheduledOn, or the newest coach value's measuredOn. Null when unknown. */
  date: string | null;
};

/** The phases in which T boxes without a coach value wait for Combine Day (box state and T patch `requested`). */
export const WAITING_PHASES: readonly CombineDayPhase[] = ['requested', 'booked', 'resultsPending'];

export function isWaitingPhase(phase: CombineDayPhase): boolean {
  return WAITING_PHASES.includes(phase);
}

/** A latest value stamped by a coach (Combine Day results, G5). */
export function isCoachValue(value: LatestValue | undefined): value is LatestValue {
  return value?.source === 'Coach';
}

/** Newest coach measuredOn in the latest values, or null. */
function newestCoachDate(latest: Record<string, LatestValue>): { any: boolean; date: string | null } {
  let any = false;
  let date: string | null = null;
  for (const value of Object.values(latest)) {
    if (!isCoachValue(value)) continue;
    any = true;
    if (value.measuredOn && (date === null || value.measuredOn > date)) date = value.measuredOn;
  }
  return { any, date };
}

/**
 * - `requested`: state requested (with or without askedToMove); date requestedOn.
 * - `booked`: state confirmed, resultsPending false; date scheduledOn.
 * - `resultsPending`: state confirmed, resultsPending true; date scheduledOn.
 * - `results`: state results, or state none with any coach value; date = the newest coach measuredOn.
 * - `none`: otherwise. A missing status means NO_COMBINE_DAY.
 */
export function combineDayPhase(status: CombineDayStatus | null | undefined, latest: Record<string, LatestValue>): CombineDayPhaseInfo {
  const s = status ?? NO_COMBINE_DAY;
  switch (s.state) {
    case 'requested':
      return { phase: 'requested', date: s.requestedOn ?? null };
    case 'confirmed':
      return { phase: s.resultsPending ? 'resultsPending' : 'booked', date: s.scheduledOn ?? null };
    case 'results':
      return { phase: 'results', date: newestCoachDate(latest).date };
    default: {
      const coach = newestCoachDate(latest);
      return coach.any ? { phase: 'results', date: coach.date } : { phase: 'none', date: null };
    }
  }
}
