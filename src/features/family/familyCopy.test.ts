import { describe, expect, it } from 'vitest';

import type { Gender } from '../../domain/athlete';
import i18nForTests from '../../test/i18nForTests';
import type { Translate } from '../scorecard/translate';

import { athleteLine, familyNames, familySubtitle, groupPossessive, showAddTile } from './familyCopy';

const t: Translate = (key, options) => i18nForTests.t(key, options ?? {}) as string;
const kid = (name: string, gender: Gender) => ({ name, gender });

describe('Family header copy', () => {
  it('Leo, Mia and Ava → “their”; Mia and Ava → “her”; two boys → “his”', () => {
    expect(familySubtitle([kid('Leo', 'Male'), kid('Mia', 'Female'), kid('Ava', 'Female')], t))
      .toBe('Leo, Mia and Ava. Each has their own card, colour and standings.');
    expect(familySubtitle([kid('Mia', 'Female'), kid('Ava', 'Female')], t)).toBe('Mia and Ava. Each has her own card, colour and standings.');
    expect(familySubtitle([kid('Leo', 'Male'), kid('Noah', 'Male')], t)).toBe('Leo and Noah. Each has his own card, colour and standings.');
  });

  it('names up to four; five or more are counted', () => {
    expect(familyNames(['Leo', 'Mia', 'Ava', 'Noah'], t)).toBe('Leo, Mia, Ava and Noah');
    expect(familyNames(['A', 'B', 'C', 'D', 'E'], t)).toBe('5 athletes');
    const six = ['Leo', 'Mia', 'Ava', 'Noah', 'Zoe', 'Sam'].map((n, i) => kid(n, i % 2 ? 'Female' : 'Male'));
    expect(familySubtitle(six, t)).toBe('6 athletes. Each has their own card, colour and standings.');
  });

  it('the group pronoun falls back to “their” for an unknown gender', () => {
    expect(groupPossessive(['Female', null])).toBe('their');
    expect(groupPossessive(['Female'])).toBe('her');
  });

  it('the card line: “14 · Boy · born March 2012”', () => {
    expect(athleteLine({ age: 14, gender: 'Male', birthYear: 2012, birthMonth: 3 }, t)).toBe('14 · Boy · born March 2012');
    expect(athleteLine({ age: 11, gender: 'Female', birthYear: 2015, birthMonth: 8 }, t)).toBe('11 · Girl · born August 2015');
  });
});

describe('the add tile', () => {
  it('shows when the count is not a multiple of three, below ten, with two or more athletes', () => {
    expect([1, 2, 3, 4, 5, 6, 8, 9, 10].map((n) => showAddTile(n, 10))).toEqual([false, true, false, true, true, false, true, false, false]);
  });
});
