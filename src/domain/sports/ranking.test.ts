import { describe, expect, it } from 'vitest';

import { ENTRY_NAMES, rankedFor, testCatalogue } from '../../test/catalogueFixture';
import type { Play, RankedSportRow } from '../athlete';

import { bySlug, byKey, entryKeys, groupOfPosition, requiresFor } from './catalogue';
import { ordinal } from './ordinal';
import { isRanked, rankOf, rankSports, toScore, topSports, withRanking } from './ranking';

const catalogue = testCatalogue();

/**
 * 48 entry results: every entry gets a distinct, close score (10.00, 10.01, … in name order, all within 1 of each
 * other) unless given. Use `null` or 'NaN' for an entry without a result.
 */
function results(scores: Record<string, unknown> = {}): { name: string; result: unknown }[] {
  return [...ENTRY_NAMES].sort().map((name, i) => ({ name, result: name in scores ? scores[name] : 10 + i / 100 }));
}

const row = (rows: RankedSportRow[], key: string): RankedSportRow => {
  const found = rows.find((r) => r.key === key);
  if (!found) throw new Error(`no row ${key}`);
  return found;
};

describe('the catalogue', () => {
  it('has 33 rows covering the 48 entries once', () => {
    expect(catalogue.total).toBe(33);
    expect(catalogue.sports).toHaveLength(33);
    const keys = entryKeys(catalogue);
    expect(keys).toHaveLength(48);
    expect(new Set(keys).size).toBe(48);
    expect([...keys].sort()).toEqual([...ENTRY_NAMES].sort());
  });

  it('looks up sports and positions by slug, key and position', () => {
    expect(bySlug(catalogue, 'stunt-cheer')).toMatchObject({ sport: { key: 'stunt_cheer', computation: null } });
    expect(bySlug(catalogue, 'stunt-cheer')?.position).toBeUndefined();
    expect(bySlug(catalogue, 'volleyball-setter')).toMatchObject({ sport: { key: 'volleyball' }, position: { key: 'volleyball_setter' } });
    expect(bySlug(catalogue, 'libero')).toMatchObject({ sport: { key: 'volleyball' }, position: { key: 'libero', slug: 'libero' } });
    expect(bySlug(catalogue, 'volleyball-rightside-hitter')?.position?.key).toBe('volleyball_rightside_hitter');
    expect(bySlug(catalogue, 'team_handball')).toBeNull();
    expect(bySlug(catalogue, 'nope')).toBeNull();
    expect(byKey(catalogue, 'team_handball')?.slug).toBe('team-handball');
    expect(byKey(catalogue, 'libero')).toBeNull();
    expect(groupOfPosition(catalogue, 'libero')?.key).toBe('volleyball');
    expect(groupOfPosition(catalogue, 'football_quarterback')?.key).toBe('football');
    expect(groupOfPosition(catalogue, 'swimming')).toBeNull();
    expect(requiresFor(catalogue, 'swimming')).toEqual([]);
    expect(requiresFor(catalogue, 'nope')).toEqual([]);
  });
});

describe('rankSports', () => {
  it('turns 48 results into 33 rows, one per catalogue row, with the catalogue total', () => {
    const { rows, total, ranked } = rankSports(catalogue, results());
    expect(rows).toHaveLength(33);
    expect(total).toBe(33);
    expect(ranked).toBe(true);
    expect(new Set(rows.map((r) => r.key)).size).toBe(33);
    expect(rows.flatMap((r) => r.positions).length).toBe(18);
    expect(rows.map((r) => r.rank)).toEqual(Array.from({ length: 33 }, (_, i) => i + 1));
  });

  it('ranks Volleyball by its own computation, not by its positions', () => {
    const { rows } = rankSports(catalogue, results({ volleyball: 30, volleyball_setter: 0.5, libero: 0.6 }));
    expect(row(rows, 'volleyball')).toMatchObject({ score: 30, rank: 33 });
    expect(row(rows, 'volleyball').positions[0]).toMatchObject({ key: 'volleyball_setter', score: 0.5, rankInGroup: 1, groupSize: 6 });
  });

  it('ranks Football by its best (lowest) position', () => {
    const { rows } = rankSports(catalogue, results({ football_tight_end: 1, football_quarterback: 4, football_running_back: 'NaN' }));
    const football = row(rows, 'football');
    expect(football).toMatchObject({ score: 1, rank: 1, slug: 'football' });
    expect(rows[0].key).toBe('football');
    expect(football.positions.map((p) => p.key)).toEqual([
      'football_tight_end', 'football_quarterback', 'football_offensive_lineman', 'football_wide_receiver', 'football_running_back',
    ]);
    expect(football.positions[football.positions.length - 1]).toMatchObject({ score: null, rankInGroup: null, tier: 'unknown' });
  });

  it('a group whose positions have no score has no score', () => {
    const { rows } = rankSports(catalogue, results({ softball_pitcher: null, softball_catcher: 'NaN', softball_infielder: NaN, softball_outfielder: undefined }));
    expect(row(rows, 'softball')).toMatchObject({ score: null, rank: null, tier: 'unknown' });
  });

  it('gives ties the same rank and skips the next (1, 2, 2, 4), tied rows ordered by key', () => {
    const { rows } = rankSports(catalogue, results({ tennis: 1, swimming: 2, archery: 2, basketball: 2, rowing: 3 }));
    expect(rows.slice(0, 5).map((r) => [r.key, r.rank])).toEqual([
      ['tennis', 1], ['archery', 2], ['basketball', 2], ['swimming', 2], ['rowing', 5],
    ]);
  });

  it('puts rows without a score last, in key order, with rank null', () => {
    const { rows } = rankSports(catalogue, results({ tennis: null, archery: 'NaN', wrestling: NaN, baseball: Infinity }));
    expect(rows.slice(-4).map((r) => [r.key, r.score, r.rank, r.tier])).toEqual([
      ['archery', null, null, 'unknown'], ['baseball', null, null, 'unknown'], ['tennis', null, null, 'unknown'], ['wrestling', null, null, 'unknown'],
    ]);
    // The last ranked row reads "No. 29 of 33".
    expect(rows[28].rank).toBe(29);
  });

  it('treats a missing result as no score', () => {
    const { rows } = rankSports(catalogue, results().filter((r) => r.name !== 'golf'));
    expect(row(rows, 'golf')).toMatchObject({ score: null, rank: null });
  });

  it('ranks equal positions "1st", "1st", "3rd of 6 positions" (competition ranks, ties by key)', () => {
    const { rows } = rankSports(catalogue, results({
      volleyball_setter: 1, libero: 1, defensive_specialist: 2, volleyball_middle_blocker: 3, volleyball_outside_hitter: 3,
      volleyball_rightside_hitter: 'NaN',
    }));
    const positions = row(rows, 'volleyball').positions;
    expect(positions.map((p) => [p.key, p.rankInGroup])).toEqual([
      ['libero', 1], ['volleyball_setter', 1], ['defensive_specialist', 3], ['volleyball_middle_blocker', 4],
      ['volleyball_outside_hitter', 4], ['volleyball_rightside_hitter', null],
    ]);
    expect(positions.map((p) => (p.rankInGroup ? `${ordinal(p.rankInGroup)} of ${p.groupSize} positions` : '—'))).toEqual([
      '1st of 6 positions', '1st of 6 positions', '3rd of 6 positions', '4th of 6 positions', '4th of 6 positions', '—',
    ]);
  });

  it('marks played sports, positions and groups', () => {
    const plays: Play[] = [
      { sport: 'volleyball', position: 'volleyball_setter' },
      { sport: 'football', position: 'football_quarterback' },
      { sport: 'swimming', position: null },
    ];
    const { rows } = rankSports(catalogue, results(), plays);
    expect(rows.filter((r) => r.played).map((r) => r.key).sort()).toEqual(['football', 'swimming', 'volleyball']);
    const volleyball = row(rows, 'volleyball');
    expect(volleyball.positions.filter((p) => p.played).map((p) => p.key)).toEqual(['volleyball_setter']);
    expect(row(rows, 'football').positions.filter((p) => p.played).map((p) => p.key)).toEqual(['football_quarterback']);
    // A short form is not a position key: it marks the sport only.
    const short = rankSports(catalogue, results(), [{ sport: 'volleyball', position: 'setter' }]).rows;
    expect(row(short, 'volleyball').played).toBe(true);
    expect(row(short, 'volleyball').positions.some((p) => p.played)).toBe(false);
  });

  it('gives each row and position slugs', () => {
    const { rows } = rankSports(catalogue, results());
    expect(row(rows, 'stunt_cheer').slug).toBe('stunt-cheer');
    expect(row(rows, 'volleyball').positions.find((p) => p.key === 'libero')?.slug).toBe('libero');
  });
});

describe('tiers on rows and positions', () => {
  it('a position gets the tier of its own score', () => {
    // Scores 10.00…10.47 are within 1; libero at 12 opens a gap > 1 → top2; volleyball itself stays top1.
    const { rows } = rankSports(catalogue, results({ libero: 12 }));
    const volleyball = row(rows, 'volleyball');
    expect(volleyball.tier).toBe('top1');
    expect(volleyball.positions.find((p) => p.key === 'libero')?.tier).toBe('top2');
    expect(volleyball.positions.filter((p) => p.key !== 'libero').every((p) => p.tier === 'top1')).toBe(true);
  });

  it('a group without its own score gets its best position\'s tier', () => {
    const { rows } = rankSports(catalogue, results({
      stunt_cheer_flyer: 14, stunt_cheer_base: 16, stunt_cheer_back_spot: 'NaN',
    }));
    const stunt = row(rows, 'stunt_cheer');
    expect(stunt.score).toBe(14);
    expect(stunt.positions.map((p) => p.tier)).toEqual(['top2', 'top3', 'unknown']);
    expect(stunt.tier).toBe('top2');
  });

  it('tiers count every entry score, positions included (48, as production)', () => {
    // Libero (a position) at 5 opens a tier of its own: tennis at 6.5 is two gaps up (top3), not one (top2).
    const scores = Object.fromEntries(ENTRY_NAMES.map((n) => [n, 1]));
    const { rows } = rankSports(catalogue, results({ ...scores, libero: 5, tennis: 6.5 }));
    expect(row(rows, 'tennis').tier).toBe('top3');
    expect(row(rows, 'swimming').tier).toBe('top1');
  });
});

describe('README decision 15: no tiers and no ranks while all results are equal', () => {
  const allZero = () => ENTRY_NAMES.map((name) => ({ name, result: 0 }));

  it('all 48 scores 0 (only age and gender known) → no ranks, no tiers, nothing in the top 5', () => {
    const { rows, total, ranked } = rankSports(catalogue, allZero(), [{ sport: 'volleyball', position: 'volleyball_setter' }]);
    expect(ranked).toBe(false);
    expect(total).toBe(33);
    expect(rows).toHaveLength(33);
    expect(rows.every((r) => r.rank === null && r.tier === 'unknown' && r.score === 0)).toBe(true);
    expect(rows.flatMap((r) => r.positions).every((p) => p.rankInGroup === null && p.tier === 'unknown')).toBe(true);
    // Order stays deterministic (key order) and plays are still marked.
    expect(rows.map((r) => r.key)).toEqual([...rows.map((r) => r.key)].sort());
    expect(rows.find((r) => r.key === 'volleyball')?.played).toBe(true);
    expect(topSports(rows, 5)).toEqual([]);
    expect(rankOf(rows, 'archery')).toBeNull();
    expect(isRanked(rows)).toBe(false);
  });

  it('equal finite results with some NaN entries are still unranked', () => {
    const scores = allZero().map((r, i) => (i % 3 === 0 ? { ...r, result: 'NaN' } : { ...r, result: 7.25 }));
    const { rows, ranked } = rankSports(catalogue, scores);
    expect(ranked).toBe(false);
    expect(rows.every((r) => r.rank === null && r.tier === 'unknown')).toBe(true);
  });

  it('one finite result, or none, ranks nothing', () => {
    const one = allZero().map((r) => ({ ...r, result: r.name === 'golf' ? 3 : null }));
    expect(rankSports(catalogue, one).ranked).toBe(false);
    expect(rankSports(catalogue, allZero().map((r) => ({ ...r, result: 'NaN' }))).ranked).toBe(false);
  });

  it('a single different score is enough to rank (all within 1: every badge top1)', () => {
    const scores = allZero().map((r) => (r.name === 'golf' ? { ...r, result: 0.5 } : r));
    const { rows, ranked } = rankSports(catalogue, scores);
    expect(ranked).toBe(true);
    expect(rows.every((r) => r.tier === 'top1')).toBe(true);
    expect(rows[rows.length - 1]).toMatchObject({ key: 'golf', rank: 33 });
    expect(rows[0].rank).toBe(1);
    expect(rows[31].rank).toBe(1);
  });
});

describe('topSports, rankOf', () => {
  it('returns the rows ranked No. 1 to 5 in rank order', () => {
    const { rows } = rankSports(catalogue, results());
    const top = topSports(rows, 5);
    expect(top.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5]);
    expect(top).toEqual(rows.slice(0, 5));
  });

  it('returns six rows when No. 5 is tied, and never an Unknown row', () => {
    const { rows } = rankSports(catalogue, results({
      tennis: 1, swimming: 2, rowing: 3, golf: 4, archery: 5, basketball: 5, badminton: 6,
    }));
    const top = topSports(rows, 5);
    expect(top.map((r) => [r.key, r.rank])).toEqual([
      ['tennis', 1], ['swimming', 2], ['rowing', 3], ['golf', 4], ['archery', 5], ['basketball', 5],
    ]);
    const few = rankSports(catalogue, ENTRY_NAMES.map((name) => ({ name, result: name === 'tennis' ? 1 : name === 'golf' ? 2 : 'NaN' }))).rows;
    expect(topSports(few, 5).map((r) => r.key)).toEqual(['tennis', 'golf']);
  });

  it('keeps every row tied at No. n, in rank order whatever order the rows come in', () => {
    const { rows } = rankSports(catalogue, results({ tennis: 1, swimming: 1, rowing: 1, golf: 1 }));
    expect(topSports([...rows].reverse(), 3).map((r) => r.key)).toEqual(['golf', 'rowing', 'swimming', 'tennis']);
    expect(topSports(rows, 0)).toEqual([]);
  });

  it('rankOf reads a row\'s rank; null for Unknown rows and unknown keys', () => {
    const { rows } = rankSports(catalogue, results({ tennis: 1, swimming: 'NaN' }));
    expect(rankOf(rows, 'tennis')).toBe(1);
    expect(rankOf(rows, 'swimming')).toBeNull();
    expect(rankOf(rows, 'libero')).toBeNull();
    expect(rankOf(rows, 'nope')).toBeNull();
  });
});

describe('toScore, withRanking', () => {
  it('parses results: finite numbers and numeric strings; NaN, "NaN", null, Infinity → null', () => {
    expect([1.5, '2.25', 0, 'NaN', NaN, null, undefined, Infinity, '', 'abc', {}].map(toScore))
      .toEqual([1.5, 2.25, 0, null, null, null, null, null, null, null, null]);
  });

  it('adds rows and total to the results; without a catalogue rows [] and total null', () => {
    const base = { sports: [{ name: 'tennis', result: 1 }, { name: 'golf', result: 3 }], metrics: { bmi: null, bmi_at_18: null, height_at_18: null }, sharpness: 10, profileWarnings: [], rows: [], total: null };
    const ranked = withRanking(base, catalogue, [{ sport: 'golf', position: null }]);
    expect(ranked).toMatchObject({ sharpness: 10, total: 33 });
    expect(ranked.rows.slice(0, 2)).toMatchObject([{ key: 'tennis', rank: 1, tier: 'top1' }, { key: 'golf', rank: 2, tier: 'top2', played: true }]);
    expect(withRanking(base, null)).toBe(base);
    expect(withRanking(ranked, null)).toMatchObject({ rows: [], total: null, sharpness: 10 });
  });
});

describe('rankedFor (test fixture for mocked sources)', () => {
  it('gives ranked rows from a few scores', () => {
    const ranked = rankedFor({ volleyball: 1.2, swimming: 2.5 }, [{ sport: 'swimming', position: null }]);
    expect(ranked.total).toBe(33);
    expect(ranked.sports).toHaveLength(48);
    expect(topSports(ranked.rows, 5).map((r) => [r.key, r.rank, r.tier, r.played])).toEqual([
      ['volleyball', 1, 'top1', false], ['swimming', 2, 'top2', true],
    ]);
  });
});
