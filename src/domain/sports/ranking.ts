// Grouped ranking (01-base B4, spec in G2-C1): the raw EvaluateAthlete sport results (48 entries) + the catalogue
// (33 rows) + the athlete's plays → the ranked rows every page reads (AthleteSource.results.rows). Pure.
//
// - Score: a result that is not a finite number (NaN, "NaN", null) is null. A lower score is a closer match.
// - Row score: the sport's own computation; a group without one (Football, Softball, Stunt Cheer) takes its best
//   (lowest) position score.
// - Order: ascending score, equal scores by key, null rows last by key. Competition ranks ("1, 2, 2, 4") over the
//   rows with a score, so the last ranked row can read "No. 33 of 33".
// - Positions: ascending within their sport (ties by key), competition ranks too ("1st", "1st", "3rd of 6
//   positions"); null positions last without a rank.
// - Tiers over every valid entry score (tiers.ts). A row and a position get the tier of their own score; a group
//   without its own score gets its best position's.
// - README decision 15: when all finite results are equal, nothing is ranked: every rank is null and every tier
//   `unknown` (pages show their "not ranked yet" state; see isRanked).
import type { AthleteResults, Play, RankedPositionRow, RankedSportRow, SportResult } from '../athlete';

import type { SportCatalogue } from './catalogue';
import { allResultsEqual, tierBoundaries, tierOf } from './tiers';

/** A raw formula result → a finite number or null (`NaN`, `"NaN"`, `null`, `Infinity`, anything else). */
export function toScore(result: unknown): number | null {
  const n = typeof result === 'string' && result.trim() !== '' ? Number(result) : result;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

/** A raw entry result as the ranking accepts it (EvaluateAthlete's `{ name, result }`, result not yet parsed). */
export type RawSportResult = { name: string; result: unknown } | SportResult;

export interface Ranking {
  rows: RankedSportRow[];
  /** The catalogue's `total` ("of 33"). */
  total: number;
  /** False when nothing is ranked (decision 15, or no scores at all). */
  ranked: boolean;
}

const byKeyOrder = (a: { key: string }, b: { key: string }): number => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

/** Ascending score, ties by key, null scores last by key. */
function byScoreThenKey(a: { key: string; score: number | null }, b: { key: string; score: number | null }): number {
  if (a.score === null || b.score === null) {
    if (a.score === null && b.score === null) return byKeyOrder(a, b);
    return a.score === null ? 1 : -1;
  }
  return a.score - b.score || byKeyOrder(a, b);
}

/** Competition ranks over items already sorted by byScoreThenKey: 1 + the number of scores strictly lower. */
function competitionRanks(sorted: { score: number | null }[]): (number | null)[] {
  let rank = 0;
  return sorted.map((item, i) => {
    if (item.score === null) return null;
    if (i === 0 || item.score !== sorted[i - 1].score) rank = i + 1;
    return rank;
  });
}

/** The 33 ranked rows for one athlete. Results for names the catalogue doesn't list still count for tiers. */
export function rankSports(catalogue: SportCatalogue, results: readonly RawSportResult[], plays: readonly Play[] = []): Ranking {
  const scores = new Map<string, number | null>();
  for (const r of results) if (!scores.has(r.name)) scores.set(r.name, toScore(r.result));
  const scoreOf = (key: string): number | null => scores.get(key) ?? null;

  const entryScores = [...scores.values()];
  const ranked = !allResultsEqual(entryScores);
  const boundaries = tierBoundaries(entryScores);
  const tier = (score: number | null) => (ranked ? tierOf(score, boundaries) : 'unknown' as const);

  const playedSports = new Set(plays.map((p) => p.sport));
  const playedPositions = new Set(plays.map((p) => p.position).filter((p): p is string => !!p));

  const unranked: RankedSportRow[] = catalogue.sports.map((sport) => {
    const positions = sport.positions
      .map((p): RankedPositionRow => {
        const score = scoreOf(p.key);
        return {
          key: p.key, slug: p.slug, score, rankInGroup: null, groupSize: sport.positions.length, tier: tier(score),
          played: playedPositions.has(p.key),
        };
      })
      .sort(byScoreThenKey);
    if (ranked) competitionRanks(positions).forEach((rank, i) => { positions[i].rankInGroup = rank; });

    // A group without its own computation ranks by its best position (positions are sorted, nulls last).
    const score = sport.computation !== null ? scoreOf(sport.computation) : positions[0]?.score ?? null;
    return { key: sport.key, slug: sport.slug, score, rank: null, tier: tier(score), played: playedSports.has(sport.key), positions };
  });

  const rows = unranked.sort(byScoreThenKey);
  if (ranked) competitionRanks(rows).forEach((rank, i) => { rows[i].rank = rank; });
  return { rows, total: catalogue.total, ranked: ranked && rows.some((r) => r.rank !== null) };
}

/**
 * The athlete's results with B4's ranked rows and the catalogue total. Without a catalogue (not loaded yet):
 * rows [] and total null.
 */
export function withRanking(results: AthleteResults, catalogue: SportCatalogue | null, plays: readonly Play[] = []): AthleteResults {
  if (!catalogue) return results.rows.length === 0 && results.total === null ? results : { ...results, rows: [], total: null };
  const { rows, total } = rankSports(catalogue, results.sports, plays);
  return { ...results, rows, total };
}

/**
 * The top n: rows with `rank !== null && rank <= n`, in rank order, so a tie at No. n keeps every tied row (more
 * than n rows). Unknown rows never; [] when nothing is ranked (decision 15).
 */
export function topSports(rows: RankedSportRow[], n: number): RankedSportRow[] {
  return rows
    .filter((r) => r.rank !== null && r.rank <= n)
    .sort((a, b) => (a.rank as number) - (b.rank as number) || byKeyOrder(a, b));
}

/** The rank of a sport row ("No. 2 of 33"); null for an Unknown row, an unranked athlete or an unknown key. */
export function rankOf(rows: readonly RankedSportRow[], key: string): number | null {
  return rows.find((r) => r.key === key)?.rank ?? null;
}

/**
 * True when the rows carry ranks. False before the catalogue is loaded (no rows), when no result is a number, and
 * when all finite results are equal (README decision 15): pages then show their "not ranked yet" state.
 */
export function isRanked(rows: readonly RankedSportRow[]): boolean {
  return rows.some((r) => r.rank !== null);
}
