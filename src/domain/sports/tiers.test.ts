import { describe, expect, it } from 'vitest';

import type { RankTier } from '../../theme/vh/tokens';

import { ordinal, ordinalCategory } from './ordinal';
import { allResultsEqual, tierBoundaries, tierOf } from './tiers';

/** The new rule over one score set: each score's tier. */
const tiers = (scores: (number | null)[]): RankTier[] => {
  const boundaries = tierBoundaries(scores);
  return scores.map((s) => tierOf(s, boundaries));
};

// Today's production code, copied unchanged from src/hooks/UseRankedSports.ts (calculateGroups, getStatusByRank) as
// the reference for the parity test. Do not "fix" it: it documents what production shows.
const legacyCalculateGroups = (sortedScores: number[]): number[] => {
  const jumps: number[] = [];
  for (let i = 1; i < sortedScores.length; i++) jumps.push(sortedScores[i] - sortedScores[i - 1]);
  const significantJumps = jumps.filter((jump) => jump > 1);
  const groupBoundaries = [sortedScores[0]];
  for (let i = 1; i < sortedScores.length; i++) {
    if (significantJumps.includes(jumps[i - 1])) groupBoundaries.push(sortedScores[i]);
  }
  groupBoundaries.push(sortedScores[sortedScores.length - 1]);
  return groupBoundaries;
};

const legacyStatus = (score: number, groupBoundaries: number[]): RankTier => {
  if (isNaN(score)) return 'unknown';
  if (score < groupBoundaries[1]) return 'top1';
  if (groupBoundaries[2] && score < groupBoundaries[2]) return 'top2';
  if (groupBoundaries[3] && score < groupBoundaries[3]) return 'top3';
  if (groupBoundaries[4] && score < groupBoundaries[4]) return 'top4';
  if (groupBoundaries[5] && score < groupBoundaries[5]) return 'top5';
  if (groupBoundaries[6] && score < groupBoundaries[6]) return 'top6';
  return 'top7';
};

const legacyTiers = (scores: number[]): RankTier[] => {
  const sorted = scores.filter((s) => !isNaN(s)).sort((a, b) => a - b);
  const boundaries = legacyCalculateGroups(sorted);
  return scores.map((s) => legacyStatus(s, boundaries));
};

/** A small seeded generator, so the parity sets are the same on every run. */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('tiers at the boundaries (fixed rule)', () => {
  it('two gaps > 1 → three tiers', () => {
    expect(tiers([1, 1.5, 3, 3.4, 6, 6.2])).toEqual(['top1', 'top1', 'top2', 'top2', 'top3', 'top3']);
  });

  it('all scores within 1 → all top1, the worst included (the fix: production says top7 for the worst)', () => {
    expect(tiers([1.0, 1.5, 1.9])).toEqual(['top1', 'top1', 'top1']);
    expect(legacyTiers([1.0, 1.5, 1.9])).toEqual(['top1', 'top1', 'top7']);
  });

  it('a gap of exactly 1 is no boundary; production\'s doubles are kept (2.2 − 1.2 is a little over 1)', () => {
    expect(tiers([1, 2, 3])).toEqual(['top1', 'top1', 'top1']);
    expect(tierBoundaries([0.5, 1.5])).toEqual([]);
    expect(2.2 - 1.2).toBeGreaterThan(1);
    expect(tiers([1.2, 2.2])).toEqual(['top1', 'top2']);
    expect(legacyTiers([1.2, 2.2, 2.5])).toEqual(['top1', 'top2', 'top7']);
    expect(2.3 - 1.3).toBeLessThan(1);
    expect(tiers([1.3, 2.3])).toEqual(['top1', 'top1']);
  });

  it('more than six gaps → capped at top7', () => {
    const scores = [0, 2, 4, 6, 8, 10, 12, 14, 16];
    expect(tiers(scores)).toEqual(['top1', 'top2', 'top3', 'top4', 'top5', 'top6', 'top7', 'top7', 'top7']);
  });

  it('ties at the worst score share its tier', () => {
    expect(tiers([1, 3, 5, 5, 5])).toEqual(['top1', 'top2', 'top3', 'top3', 'top3']);
    expect(tiers([1, 1.2, 1.2])).toEqual(['top1', 'top1', 'top1']);
  });

  it('NaN and null entries are ignored when computing gaps, and are unknown', () => {
    expect(tierBoundaries([1, NaN, 1.8, null, 2.6])).toEqual([]);
    expect(tiers([1, NaN, 1.8, null, 2.6])).toEqual(['top1', 'unknown', 'top1', 'unknown', 'top1']);
    expect(tiers([1, NaN, 3])).toEqual(['top1', 'unknown', 'top2']);
  });

  it('the tier skipped by production is used: gaps at 3 and 5 make tiers 1, 2, 3', () => {
    // Validation V-B #4: [1, 1.5, 3, 3.5] → production boundaries [1, 3, 3.5]: 3.5 gets top7, tiers 3 to 6 skipped.
    expect(legacyTiers([1, 1.5, 3, 3.5])).toEqual(['top1', 'top1', 'top2', 'top7']);
    expect(tiers([1, 1.5, 3, 3.5])).toEqual(['top1', 'top1', 'top2', 'top2']);
  });

  it('works on unsorted input and negative scores', () => {
    expect(tiers([5, -3, 0, 2])).toEqual(['top4', 'top1', 'top2', 'top3']);
  });
});

describe('parity with production\'s getStatusByRank', () => {
  it('with fewer than six gaps, only entries equal to the worst score change', () => {
    const random = prng(20261205);
    let changed = 0;
    let unchanged = 0;
    for (let set = 0; set < 500; set++) {
      // 48 entries, clustered so most sets have 0 to 5 gaps > 1; some NaN.
      const clusters = 1 + Math.floor(random() * 6);
      const centres = Array.from({ length: clusters }, () => 1 + random() * 25);
      const scores = Array.from({ length: 48 }, () => {
        if (random() < 0.05) return NaN;
        const centre = centres[Math.floor(random() * clusters)];
        return Math.round((centre + random() * 1.5) * 100) / 100;
      });
      const gaps = tierBoundaries(scores).length;
      if (gaps >= 6) continue;
      const worst = Math.max(...scores.filter((s) => !isNaN(s)));
      const now = tiers(scores);
      const before = legacyTiers(scores);
      scores.forEach((s, i) => {
        if (s === worst) {
          // The worst entries: production says top7; the fix gives the tier of their own gap count.
          expect(before[i]).toBe('top7');
          expect(now[i]).toBe(`top${gaps + 1}`);
          if (now[i] !== before[i]) changed++;
        } else {
          expect(now[i]).toBe(before[i]);
          unchanged++;
        }
      });
    }
    expect(changed).toBeGreaterThan(100);
    expect(unchanged).toBeGreaterThan(10_000);
  });

  it('with six gaps or more, nothing changes', () => {
    const scores = [1, 3, 5, 7, 9, 11, 13, 13.5, 15, 15];
    expect(tiers(scores)).toEqual(legacyTiers(scores));
  });
});

describe('allResultsEqual (README decision 15)', () => {
  it('is true for all-equal finite results, a single one or none; NaN ignored', () => {
    expect(allResultsEqual([0, 0, 0])).toBe(true);
    expect(allResultsEqual([2.5, NaN, 2.5, null])).toBe(true);
    expect(allResultsEqual([3])).toBe(true);
    expect(allResultsEqual([NaN, null])).toBe(true);
    expect(allResultsEqual([])).toBe(true);
    expect(allResultsEqual([0, 0.001])).toBe(false);
  });
});

describe('ordinal', () => {
  it('reads English ordinals from the plural rules', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map((n) => ordinal(n))).toEqual([
      '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th',
    ]);
    expect(ordinalCategory(3)).toBe('few');
  });

  it('takes its text from a translate function when given', () => {
    const t = ((key: string, o: { n: number }) => `${key}:${o.n}`) as unknown as Parameters<typeof ordinal>[1];
    expect(ordinal(2, t)).toBe('sports.ordinal.two:2');
  });
});
