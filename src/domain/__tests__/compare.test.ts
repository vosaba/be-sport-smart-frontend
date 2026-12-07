import { describe, expect, it } from 'vitest';

import { MAX_PICKS, slugsInAddress, tapeModel, validPicks } from '../compare';

import { BASKETBALL, M, ORDER, SWIMMING, VOLLEYBALL } from './fixtures/compareFixtures';

// G2-C5: the address and the table's rows (the design's made-up levels, d_g2.py USES).

describe('the compare address', () => {
  it('reads the slugs: trimmed, repeats and empty ones dropped, in address order', () => {
    expect(slugsInAddress('?compare=volleyball,swimming,basketball')).toEqual(['volleyball', 'swimming', 'basketball']);
    expect(slugsInAddress('?compare=volleyball,,volleyball, swimming ')).toEqual(['volleyball', 'swimming']);
    expect(slugsInAddress('?compare=')).toEqual([]);
    expect(slugsInAddress('')).toEqual([]);
    expect(slugsInAddress('?a=x&compare=rowing')).toEqual(['rowing']);
  });

  it('keeps only sports, at most three', () => {
    const sports = new Set(['volleyball', 'swimming', 'basketball', 'rowing']);
    const isSport = (s: string) => sports.has(s);
    expect(MAX_PICKS).toBe(3);
    expect(validPicks(['volleyball', 'swimming', 'basketball'], isSport)).toEqual(['volleyball', 'swimming', 'basketball']);
    expect(validPicks(['volleyball', 'curling', 'volleyball-setter', 'swimming'], isSport)).toEqual(['volleyball', 'swimming']);
    expect(validPicks(['volleyball', 'swimming', 'basketball', 'rowing'], isSport)).toEqual(['volleyball', 'swimming', 'basketball']);
    expect(validPicks(['curling'], isSport)).toEqual([]);
  });
});

describe('the tale of the tape rows', () => {
  const tape = tapeModel([VOLLEYBALL, SWIMMING, BASKETBALL], ORDER);

  it('sorts by difference, then measure order; agree rows after; the footer names what nobody uses', () => {
    expect(tape.differ.map((r) => r.measure)).toEqual([M.rhr, M.jump, M.shuttle, M.throw, M.kick, M.height, M.weight, M.wing, M.body]);
    expect(tape.agree.map((r) => r.measure)).toEqual([M.age, M.gender]);
    expect(tape.unused).toEqual([M.face, M.blood]);
  });

  it('gives every sport its level; a measure a sport does not use is 0', () => {
    const row = (m: string) => tape.differ.find((r) => r.measure === m)!;
    expect(row(M.rhr).levels).toEqual([1, 3, 1]);
    expect(row(M.kick).levels).toEqual([0, 2, 0]);
    expect(row(M.throw).levels).toEqual([2, 0, 2]);
    expect(row(M.rhr).spread).toBe(2);
    expect(row(M.height).spread).toBe(1);
  });

  it('marks every bar at the row maximum gold, only when the row is not all equal (p07 B)', () => {
    const gold = (m: string) => tape.differ.find((r) => r.measure === m)!.gold;
    expect(gold(M.jump)).toEqual([true, false, true]);
    expect(gold(M.throw)).toEqual([true, false, true]);
    expect(gold(M.height)).toEqual([true, false, true]);
    expect(gold(M.weight)).toEqual([false, true, true]);
    expect(gold(M.wing)).toEqual([true, true, false]);
    expect(gold(M.kick)).toEqual([false, true, false]);
    for (const row of tape.agree) expect(row.gold).toEqual([false, false, false]);
  });

  it('handles a pair, a sport without a profile and a measure the list does not know', () => {
    const pair = tapeModel([VOLLEYBALL, BASKETBALL], ORDER);
    expect(pair.differ.map((r) => r.measure)).toEqual([M.weight, M.wing, M.shuttle]);
    const unprofiled = tapeModel([VOLLEYBALL, { key: 'curling', uses: null }], ORDER);
    expect(unprofiled.differ.every((r) => r.levels[1] === 0)).toBe(true);
    const odd = tapeModel([{ key: 'a', uses: [{ measure: 'grip', level: 3 }] }, { key: 'b', uses: [{ measure: 'grip', level: 1 }] }], ORDER);
    expect(odd.differ.map((r) => r.measure)).toEqual(['grip']);
    expect(odd.unused).toEqual(ORDER);
  });
});
