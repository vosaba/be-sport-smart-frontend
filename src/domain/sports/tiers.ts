// Recommendation tiers (the seven badges "The Best Choice" … "Not Recommended", plus "Unknown"): production's
// calculateGroups and getStatusByRank (src/hooks/UseRankedSports.ts), ported with one fix (01-base B4, G2-C1).
//
// Production: the boundaries are the lowest score, every score that starts a gap > 1, and the worst score; a score
// below boundary k (k = 1..6) gets tier k, anything else top7. Because the worst score is always a boundary, the worst
// entry is always "Not Recommended" even when every score is close, and the tiers between are skipped.
// Fixed rule: the boundaries are the starts of gaps > 1 only; tier = 1 + the number of boundaries ≤ score, capped at
// 7. With fewer than six gaps the fix changes only the entries equal to the worst score. Production's arithmetic is
// kept (doubles as they are: 2.1 − 1.1 is a little over 1, so it is a gap).
import type { RankTier } from '../../theme/vh/tokens';

export const TIERS = ['top1', 'top2', 'top3', 'top4', 'top5', 'top6', 'top7'] as const satisfies readonly RankTier[];

/** The threshold production uses: a gap must be larger than this to start a new tier. */
export const TIER_GAP = 1;

/** Sorted ascending, non-finite values (NaN, ±Infinity) dropped. */
export function finiteSorted(scores: readonly (number | null)[]): number[] {
  return scores.filter((s): s is number => typeof s === 'number' && Number.isFinite(s)).sort((a, b) => a - b);
}

/** The scores that start a gap > 1, over every valid entry score (all 48 sports and positions). */
export function tierBoundaries(scores: readonly (number | null)[]): number[] {
  const sorted = finiteSorted(scores);
  const boundaries: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] - sorted[i - 1] > TIER_GAP) boundaries.push(sorted[i]);
  }
  return boundaries;
}

/** The tier of one score: 1 + boundaries ≤ score, capped at top7; null or not finite → unknown. */
export function tierOf(score: number | null, boundaries: readonly number[]): RankTier {
  if (score === null || !Number.isFinite(score)) return 'unknown';
  let below = 0;
  for (const boundary of boundaries) if (boundary <= score) below++;
  return TIERS[Math.min(below, TIERS.length - 1)];
}

/**
 * README decision 15: when every finite result is the same (e.g. only age and gender known, all 48 scores 0), or
 * there are fewer than two finite results, nothing is ranked: no tiers, no ranks.
 */
export function allResultsEqual(scores: readonly (number | null)[]): boolean {
  const sorted = finiteSorted(scores);
  return sorted.length < 2 || sorted[0] === sorted[sorted.length - 1];
}
