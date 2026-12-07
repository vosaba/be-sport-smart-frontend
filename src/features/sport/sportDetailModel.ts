// The sport detail's pure parts (G2-C4): which rows "What this sport uses" lists, and what the "At Combine Day" block
// shows. No React, no store; the panel's hook (useSportDetail) feeds them.
import type { Measure } from '../../api/core';
import type { LatestValue } from '../../domain/athlete';
import type { SportUse, UseLevel } from '../../domain/sports/catalogue';
import type { CombineDayStatus } from '../combine-day/combineDayStatus';
import type { CombineDayPhaseInfo } from '../scorecard/combineDayPhase';

/** One row of "What this sport uses": a level (pips) when the sport is profiled, else null. */
export interface UsesRow {
  measure: string;
  level: UseLevel | null;
}

/**
 * - levels: C2's profile, by level (a lot first), then measure order; with the "Not used" footer.
 * - needs: a sport C2 couldn't profile: its required measures without pips, "What it needs" for a legend.
 * - loading: profiles not ready yet: the required measures with pip skeletons, no footer.
 */
export type UsesModel =
  | { kind: 'levels'; rows: UsesRow[]; notUsed: string[] }
  | { kind: 'needs'; rows: UsesRow[] }
  | { kind: 'loading'; rows: UsesRow[] };

const orderOf = (measures: readonly Pick<Measure, 'name'>[]) => {
  const order = new Map(measures.map((m, i) => [m.name, i]));
  return (name: string) => order.get(name) ?? Number.MAX_SAFE_INTEGER;
};

export interface UsesInput {
  uses: readonly SportUse[] | null;
  profilesReady: boolean;
  requires: readonly string[];
  notUsed: readonly string[];
  /** The measure list, in measure order. */
  measures: readonly Pick<Measure, 'name'>[];
}

export function usesModel({ uses, profilesReady, requires, notUsed, measures }: UsesInput): UsesModel {
  const at = orderOf(measures);
  const byOrder = (a: string, b: string) => at(a) - at(b) || (a < b ? -1 : a > b ? 1 : 0);
  const required = [...new Set(requires)].sort(byOrder).map((measure) => ({ measure, level: null }));
  if (!profilesReady) return { kind: 'loading', rows: required };
  if (!uses) return { kind: 'needs', rows: required };
  const rows = [...uses].sort((a, b) => b.level - a.level || byOrder(a.measure, b.measure)).map(({ measure, level }) => ({ measure, level }));
  return { kind: 'levels', rows, notUsed: [...notUsed] };
}

/** What the "At Combine Day" block says after its intro, by the athlete's Combine Day status (G5; none until G5-C8). */
export type CombineDayBlockState = 'request' | 'requested' | 'askedToMove' | 'booked' | 'resultsPending';

export interface CombineDayBlock {
  /** The timed events without a value, in measure order ("A coach times these three."). */
  events: string[];
  /** The sum of their B2 points ("They add the last 35 sharpness points."); never hard-coded. */
  points: number;
  state: CombineDayBlockState;
}

const hasValue = (v: LatestValue | undefined): boolean => !!v && v.value !== null && v.value !== '';

/**
 * The block, shown only while Combine Day is pending for this sport (it uses a timed event without a value); null
 * otherwise. `results` with an event still missing reads as `none` for it: the block asks for Combine Day again.
 */
export function combineDayBlock(
  pending: boolean,
  measures: readonly Pick<Measure, 'name' | 'atFacility' | 'points'>[],
  latest: Readonly<Record<string, LatestValue>>,
  info: CombineDayPhaseInfo,
  status: CombineDayStatus,
): CombineDayBlock | null {
  if (!pending) return null;
  const open = measures.filter((m) => m.atFacility && !hasValue(latest[m.name]));
  if (open.length === 0) return null;
  const points = open.reduce((sum, m) => sum + (m.points ?? 0), 0);
  let state: CombineDayBlockState;
  switch (info.phase) {
    case 'requested': state = status.askedToMove ? 'askedToMove' : 'requested'; break;
    case 'booked': state = 'booked'; break;
    case 'resultsPending': state = 'resultsPending'; break;
    default: state = 'request';
  }
  return { events: open.map((m) => m.name), points, state };
}
