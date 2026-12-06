import { describe, expect, it } from 'vitest';

import { rankedFor, testCatalogue } from '../../test/catalogueFixture';

import { isTeamSport, sharedSportHints, sharedWith, TEAM_SPORTS } from '.';

// G4-C6. Top fives from the design: _src/dk.py LEO and MIA (first five rows), _src/d_g2.py TOP5 for Ava. Rows are
// B4's ranked rows built by the real ranking from made-up scores (a lower score is a closer match).
const rowsOf = (order: string[], extra: Record<string, number | null> = {}) =>
  ({ rows: rankedFor({ ...Object.fromEntries(order.map((key, i) => [key, 1 + i / 2])), ...extra }).rows });

const LEO_TOP5 = ['basketball', 'volleyball', 'rowing', 'swimming', 'team_handball'];
const MIA_TOP5 = ['volleyball', 'rowing', 'tennis', 'basketball', 'swimming'];
const MIA_WIDE = ['tennis', 'badminton', 'fencing', 'diving', 'swimming'];
// Stunt Cheer is a group row: it ranks by its best position.
const AVA_TOP5 = ['gymnastics', 'diving', 'stunt_cheer_flyer', 'synchronized_swimming', 'acrobatics_and_tumbling'];
// Everyone also has a few lower sports, so the top five are a real top five.
const TAIL = { golf: 9, archery: 9.5, sailing: 10 };

const leo = { id: 'leo' };
const mia = { id: 'mia' };
const ava = { id: 'ava' };

describe('sharedSportHints', () => {
  it('Leo and Mia: band 3 with volleyball and rowing, in Leo’s rank order', () => {
    const results = { leo: rowsOf(LEO_TOP5, TAIL), mia: rowsOf(MIA_TOP5, TAIL) };
    expect(sharedSportHints([leo, mia], results)).toEqual([{ athleteIds: ['leo', 'mia'], band: 3, sports: ['volleyball', 'rowing'] }]);
  });

  it('a Mia whose top 5 is Tennis, Badminton, Fencing, Diving, Swimming: band 5 with swimming', () => {
    const results = { leo: rowsOf(LEO_TOP5, TAIL), mia: rowsOf(MIA_WIDE, TAIL) };
    expect(sharedSportHints([leo, mia], results)).toEqual([{ athleteIds: ['leo', 'mia'], band: 5, sports: ['swimming'] }]);
  });

  it('Ava shares nothing with Leo or Mia: no card', () => {
    const results = { leo: rowsOf(LEO_TOP5, TAIL), mia: rowsOf(MIA_TOP5, TAIL), ava: rowsOf(AVA_TOP5, TAIL) };
    const hints = sharedSportHints([leo, mia, ava], results);
    expect(hints).toHaveLength(1);
    expect(hints[0].athleteIds).toEqual(['leo', 'mia']);
    expect(sharedSportHints([leo, ava], results)).toEqual([]);
    expect(sharedSportHints([mia, ava], results)).toEqual([]);
  });

  it('one athlete, or nobody: nothing', () => {
    expect(sharedSportHints([leo], { leo: rowsOf(LEO_TOP5) })).toEqual([]);
    expect(sharedSportHints([], {})).toEqual([]);
  });

  it('three band-3 sports: two are named', () => {
    const same = ['rowing', 'volleyball', 'basketball', 'tennis', 'golf'];
    const results = { leo: rowsOf(same), mia: rowsOf(['basketball', 'rowing', 'volleyball', 'golf', 'tennis']) };
    expect(sharedSportHints([leo, mia], results)).toEqual([{ athleteIds: ['leo', 'mia'], band: 3, sports: ['rowing', 'volleyball'] }]);
  });

  it('band 3 names only the sports both have in their top 3, never a band-5 one', () => {
    // Swimming is No. 1 for Leo but No. 5 for Mia (band 5); volleyball is in both top 3s.
    const results = { leo: rowsOf(['swimming', 'volleyball', 'golf', 'tennis', 'rowing']), mia: rowsOf(['volleyball', 'archery', 'sailing', 'fencing', 'swimming']) };
    expect(sharedSportHints([leo, mia], results)).toEqual([{ athleteIds: ['leo', 'mia'], band: 3, sports: ['volleyball'] }]);
  });

  it('Unknown rows never count, even when both athletes lack a score for the same sport', () => {
    // Two scored sports each; everything else is Unknown (no rank), so nothing else is shared.
    const results = { leo: rowsOf(['golf', 'archery']), mia: rowsOf(['tennis', 'sailing']) };
    expect(sharedSportHints([leo, mia], results)).toEqual([]);
  });

  it('nothing ranked (all results equal, README decision 15): no card', () => {
    const flat = { rows: rankedFor({ volleyball: 0, rowing: 0, swimming: 0 }).rows };
    expect(flat.rows.every((r) => r.rank === null)).toBe(true);
    expect(sharedSportHints([leo, mia], { leo: flat, mia: flat })).toEqual([]);
  });

  it('athletes without results (or without rows yet) are skipped', () => {
    const results = { leo: rowsOf(LEO_TOP5), ava: { rows: [] }, mia: rowsOf(MIA_TOP5) };
    expect(sharedSportHints([leo, { id: 'noah' }, ava, mia], results)).toEqual([{ athleteIds: ['leo', 'mia'], band: 3, sports: ['volleyball', 'rowing'] }]);
  });

  it('at most three cards: band 3 first, then family order', () => {
    // Four athletes, six pairs. Only C and D share a top-3 sport; every pair shares swimming at No. 5.
    const base = ['archery', 'golf', 'sailing', 'fencing', 'swimming'];
    const a = rowsOf(['tennis', 'rowing', 'diving', 'badminton', 'swimming']);
    const b = rowsOf(['wrestling', 'skiing_nordic', 'triathlon', 'bowling', 'swimming']);
    const c = rowsOf(base);
    const d = rowsOf(['squash', 'riflery', 'sailing', 'equestrian_horseback', 'swimming']);
    const athletes = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
    const hints = sharedSportHints(athletes, { a, b, c, d });
    expect(hints).toEqual([
      { athleteIds: ['c', 'd'], band: 3, sports: ['sailing'] },
      { athleteIds: ['a', 'b'], band: 5, sports: ['swimming'] },
      { athleteIds: ['a', 'c'], band: 5, sports: ['swimming'] },
    ]);
  });

  it('returns no rank and no score', () => {
    const results = { leo: rowsOf(LEO_TOP5, TAIL), mia: rowsOf(MIA_TOP5, TAIL) };
    const [hint] = sharedSportHints([leo, mia], results);
    expect(Object.keys(hint).sort()).toEqual(['athleteIds', 'band', 'sports']);
    expect(JSON.stringify(hint)).not.toMatch(/rank|score|tier/i);
    const [entry] = sharedWith('mia', 'rowing', [leo, mia], results);
    expect(Object.keys(entry).sort()).toEqual(['athlete', 'athleteId', 'band']);
  });
});

describe('sharedWith', () => {
  const results = { leo: rowsOf(LEO_TOP5, TAIL), mia: rowsOf(MIA_TOP5, TAIL), ava: rowsOf(AVA_TOP5, TAIL) };
  const family = [leo, mia, ava];

  it('Mia’s rowing → Leo, band 3; swimming → Leo, band 5; tennis → nobody', () => {
    expect(sharedWith('mia', 'rowing', family, results)).toEqual([{ athleteId: 'leo', athlete: leo, band: 3 }]);
    expect(sharedWith('mia', 'swimming', family, results)).toEqual([{ athleteId: 'leo', athlete: leo, band: 5 }]);
    expect(sharedWith('mia', 'tennis', family, results)).toEqual([]);
  });

  it('empty when the sport is not in this athlete’s own top 5, even if a sibling has it', () => {
    expect(sharedWith('ava', 'volleyball', family, results)).toEqual([]);
    expect(sharedWith('leo', 'golf', family, results)).toEqual([]);
  });

  it('one athlete, unknown athlete, or no results: empty', () => {
    expect(sharedWith('mia', 'volleyball', [mia], results)).toEqual([]);
    expect(sharedWith('noah', 'volleyball', family, results)).toEqual([]);
    expect(sharedWith('mia', 'volleyball', family, {})).toEqual([]);
  });

  it('every other athlete with it, in family order (the athlete passed back for name and colour)', () => {
    const named = [{ id: 'leo', name: 'Leo' }, { id: 'mia', name: 'Mia' }, { id: 'zoe', name: 'Zoe' }];
    const withZoe = { ...results, zoe: rowsOf(['golf', 'rowing', 'archery', 'tennis', 'sailing']) };
    expect(sharedWith('mia', 'rowing', named, withZoe)).toEqual([
      { athleteId: 'leo', athlete: named[0], band: 3 },
      { athleteId: 'zoe', athlete: named[2], band: 3 },
    ]);
  });

  it('a tie in B4’s ranking (two sports both No. 5) keeps both in the top 5', () => {
    // Mia: swimming and diving tie at No. 5 (competition ranks 1, 2, 3, 4, 5, 5).
    const tied = rowsOf(['volleyball', 'rowing', 'tennis', 'basketball'], { swimming: 4, diving: 4 });
    expect(tied.rows.filter((r) => r.rank === 5).map((r) => r.key).sort()).toEqual(['diving', 'swimming']);
    const withTie = { ...results, mia: tied };
    expect(sharedWith('mia', 'swimming', family, withTie)).toEqual([{ athleteId: 'leo', athlete: leo, band: 5 }]);
    expect(sharedWith('mia', 'diving', family, withTie)).toEqual([{ athleteId: 'ava', athlete: ava, band: 5 }]);
    expect(sharedSportHints([mia, ava], withTie)).toEqual([{ athleteIds: ['mia', 'ava'], band: 5, sports: ['diving'] }]);
  });

  it('a tie at No. 3 counts as top 3 for both rows', () => {
    const tied = rowsOf(['basketball', 'volleyball'], { rowing: 2, swimming: 2, golf: 5 });
    expect(sharedWith('mia', 'swimming', family, { ...results, mia: tied, leo: rowsOf(['swimming', 'golf', 'tennis']) }))
      .toEqual([{ athleteId: 'leo', athlete: leo, band: 3 }]);
  });
});

describe('team sports', () => {
  it('the design’s eight plus the added five, as catalogue keys', () => {
    for (const key of ['volleyball', 'basketball', 'team_handball', 'soccer', 'water_polo', 'softball', 'field_hockey', 'lacrosse']) expect(isTeamSport(key)).toBe(true);
    for (const key of ['football', 'ice_hockey', 'rugby', 'baseball', 'stunt_cheer']) expect(isTeamSport(key)).toBe(true);
    for (const key of ['swimming', 'rowing', 'tennis', 'diving', 'gymnastics']) expect(isTeamSport(key)).toBe(false);
    expect(TEAM_SPORTS.size).toBe(13);
    const rowKeys = new Set(testCatalogue().sports.map((s) => s.key));
    for (const key of TEAM_SPORTS) expect(rowKeys.has(key), key).toBe(true);
  });
});
