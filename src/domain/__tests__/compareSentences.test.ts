import { describe, expect, it } from 'vitest';

import en from '../../../public/locales/en/translate.json';
import type { CombineDayPhase } from '../../features/scorecard/combineDayPhase';
import { type TapeSport, tapeModel } from '../compare';
import { andList, COMPARE_SENTENCE_TEXT, compareSentences, leanSets, type SentenceInput } from '../compareSentences';

import {
  BASKETBALL, FACILITY, inSentence, M, MIA_VALUES, NAMES, nameOf, ORDER, SWIMMING, VOLLEYBALL,
} from './fixtures/compareFixtures';

// G2-C5: "What separates them", from the design's made-up levels (d_g2.py USES) and Mia's design card (MIA_ST).

function input(sports: TapeSport[], over: Partial<SentenceInput> = {}, values: Record<string, string | null> = MIA_VALUES): SentenceInput {
  return {
    sports: sports.map((s) => ({ name: NAMES[s.key] ?? s.key })),
    tape: tapeModel(sports, ORDER),
    atFacility: (m) => FACILITY.has(m),
    order: ORDER,
    nameOf,
    inSentence,
    valueText: (m) => values[m] ?? null,
    phase: 'requested' as CombineDayPhase,
    athleteName: 'Mia',
    ...over,
  };
}
const texts = (i: SentenceInput) => compareSentences(i).map((s) => s.text);

const THREE = [VOLLEYBALL, SWIMMING, BASKETBALL];

describe('compare sentences', () => {
  it('the static English file says what the code says', () => {
    const file = (en as unknown as { compare: { sentence: Record<string, unknown> } }).compare.sentence;
    expect(file).toEqual({ ...COMPARE_SENTENCE_TEXT });
  });

  it('reproduces p07 B’s three desktop sentences for Mia, with status requested', () => {
    expect(texts(input(THREE))).toEqual([
      'Volleyball and Basketball lean on height and long jump. Both are stamped: 148 cm and 162 cm.',
      'Swimming leans on wing span and resting pulse instead. Both are stamped too.',
      'Basketball uses the shuttle run most. It is requested for Combine Day, so its place may still move.',
    ]);
  });

  it('splits the sport names (drawn bold) from the rest', () => {
    const [first, , third] = compareSentences(input(THREE));
    expect(first.lead).toBe('Volleyball and Basketball');
    expect(first.rest).toBe(' lean on height and long jump. Both are stamped: 148 cm and 162 cm.');
    expect(third.lead).toBe('Basketball');
  });

  it('reproduces p07 B’s short phone form', () => {
    expect(texts(input(THREE, { short: true }))).toEqual([
      'Volleyball and Basketball lean on height and long jump. Both are stamped.',
      'Swimming leans on wing span and resting pulse instead.',
      'Basketball uses the shuttle run most; it is requested for Combine Day.',
    ]);
  });

  it('picking the same three in another order changes which set comes first', () => {
    const result = texts(input([SWIMMING, BASKETBALL, VOLLEYBALL]));
    expect(result[0]).toBe('Swimming leans on wing span and resting pulse. Both are stamped: 151 cm and 78 bpm.');
    expect(result[1]).toBe('Basketball and Volleyball lean on height and long jump instead. Both are stamped too.');
    expect(result[2]).toBe('Basketball uses the shuttle run most. It is requested for Combine Day, so its place may still move.');
  });

  it('words the Combine Day sentence by the status, long and short', () => {
    const third = (phase: CombineDayPhase, short = false) => texts(input(THREE, { phase, short }))[2];
    expect(third('none')).toBe('Basketball uses the shuttle run most. It is measured at Combine Day, so its place may still move.');
    expect(third('results')).toBe('Basketball uses the shuttle run most. It is measured at Combine Day, so its place may still move.');
    expect(third('booked')).toBe('Basketball uses the shuttle run most. It is booked for Combine Day, so its place may still move.');
    expect(third('resultsPending')).toBe('Basketball uses the shuttle run most. It was measured at Combine Day; results are on their way.');
    expect(third('none', true)).toBe('Basketball uses the shuttle run most; it is measured at Combine Day.');
    expect(third('booked', true)).toBe('Basketball uses the shuttle run most; it is booked for Combine Day.');
    expect(third('resultsPending', true)).toBe('Basketball uses the shuttle run most; results from Combine Day are on their way.');
  });

  it('leaves out the Combine Day sentence when the card holds a value for the event', () => {
    const result = texts(input(THREE, {}, { ...MIA_VALUES, [M.shuttle]: '5.1 sec', [M.kick]: '14 m/s' }));
    expect(result).toHaveLength(2);
    expect(result.join(' ')).not.toContain('Combine Day');
  });

  it('a pair', () => {
    expect(texts(input([VOLLEYBALL, BASKETBALL]))).toEqual([
      'Volleyball leans on wing span. It is stamped: 151 cm.',
      'Basketball leans on weight and wing span instead. Both are stamped too.',
      'Basketball uses the shuttle run most. It is requested for Combine Day, so its place may still move.',
    ]);
  });

  it('all sports agree: the scores decide the order', () => {
    expect(texts(input([VOLLEYBALL, VOLLEYBALL]))).toEqual(['These sports lean on the same measures, so the scores decide the order.']);
  });

  it('an open measure: Not sure and Didn’t test count as open; only home measures are named', () => {
    const open = { ...MIA_VALUES, [M.height]: null };
    expect(texts(input(THREE, {}, open))[0]).toBe('Volleyball and Basketball lean on height and long jump. Height is still open on Mia’s card.');
    const both = { ...MIA_VALUES, [M.height]: null, [M.jump]: null };
    expect(texts(input(THREE, {}, both))[0]).toBe('Volleyball and Basketball lean on height and long jump. Height and long jump are still open on Mia’s card.');
    // The first stamped line still carries the values (the open one was not "stamped").
    expect(texts(input(THREE, {}, open))[1]).toBe('Swimming leans on wing span and resting pulse instead. Both are stamped: 151 cm and 78 bpm.');
    expect(texts(input(THREE, { athleteName: null }, open))[0]).toContain('still open on your card.');
    // Short form: an open line stays, a later "too" line goes.
    expect(texts(input(THREE, { short: true }, open))[1]).toBe('Swimming leans on wing span and resting pulse instead. Both are stamped.');
  });

  it('a set of one measure reads "It is stamped"', () => {
    const one: TapeSport[] = [
      { key: 'volleyball', uses: [{ measure: M.height, level: 3 }, { measure: M.age, level: 1 }] },
      { key: 'swimming', uses: [{ measure: M.wing, level: 3 }, { measure: M.age, level: 1 }] },
    ];
    expect(texts(input(one, { phase: 'none' }))).toEqual([
      'Volleyball leans on height. It is stamped: 148 cm.',
      'Swimming leans on wing span instead. It is stamped too.',
    ]);
  });

  it('a profile measure that differs between sports never forms a lean set or counts as open', () => {
    const profile: TapeSport[] = [
      { key: 'volleyball', uses: [{ measure: M.age, level: 3 }, { measure: M.gender, level: 3 }, { measure: M.height, level: 3 }] },
      { key: 'swimming', uses: [{ measure: M.age, level: 1 }, { measure: M.height, level: 3 }, { measure: M.wing, level: 3 }] },
    ];
    const values = { ...MIA_VALUES, [M.age]: null, [M.gender]: null };
    const sets = leanSets(input(profile, {}, values));
    expect(sets.flatMap((s) => s.measures)).not.toContain(M.age);
    expect(sets.flatMap((s) => s.measures)).not.toContain(M.gender);
    expect(texts(input(profile, {}, values)).join(' ')).not.toMatch(/\bAge\b|\bGender\b|age|gender/);
  });

  it('three different sets: three sentences, and the Combine Day one waits (at most three in all)', () => {
    const lean = (key: string, a: string, b: string): TapeSport => ({
      key, uses: [{ measure: a, level: 3 }, { measure: b, level: 3 }, { measure: M.shuttle, level: key === 'volleyball' ? 3 : 1 }],
    });
    const result = texts(input([lean('volleyball', M.height, M.weight), lean('swimming', M.wing, M.body), lean('basketball', M.rhr, M.jump)]));
    expect(result).toHaveLength(3);
    expect(result.join(' ')).not.toContain('Combine Day');
  });

  it('sports sharing a set: three share one sentence', () => {
    const same: TapeSport = { key: 'x', uses: [{ measure: M.height, level: 3 }, { measure: M.wing, level: 3 }] };
    const other: TapeSport = { key: 'y', uses: [{ measure: M.height, level: 1 }] };
    const sets = leanSets(input([same, { ...same, key: 'z' }, other]));
    expect(sets).toEqual([{ sports: [0, 1], measures: [M.height, M.wing] }]);
  });

  it('lists read "a, b and c"', () => {
    expect(andList([])).toBe('');
    expect(andList(['a'])).toBe('a');
    expect(andList(['a', 'b'])).toBe('a and b');
    expect(andList(['a', 'b', 'c'])).toBe('a, b and c');
  });
});
