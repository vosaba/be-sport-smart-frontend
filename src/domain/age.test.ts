import { describe, expect, it } from 'vitest';

import ageCases from '../../tests/fixtures/age-cases.json';

import { ageInMonths, ageOn, DEFAULT_AGE_OPTIONS, formulaAgeOn, halfYearAgeOn, isAgeOutOfRange, profileAllowedOn } from './age';

/** "2026-12-05" as the browser's local date. */
const localDate = (iso: string): Date => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

// tests/fixtures/age-cases.json is the same file as the backend's (B2): server and browser agree on age.
describe('the shared age rule (tests/fixtures/age-cases.json)', () => {
  it.each(ageCases.cases.map((c) => [`${c.birthYear}-${c.birthMonth} on ${c.today}: ${c.note}`, c] as const))('%s', (_name, c) => {
    const today = localDate(c.today);
    expect(ageInMonths(c.birthYear, c.birthMonth, today)).toBe(c.ageInMonths);
    expect(ageOn(c.birthYear, c.birthMonth, today)).toBe(c.ageYears);
    expect(formulaAgeOn(c.birthYear, c.birthMonth, today)).toBe(c.ageForFormulas);
    expect(isAgeOutOfRange(c.birthYear, c.birthMonth, today)).toBe(c.ageForFormulas === null);
    expect(profileAllowedOn(c.birthYear, c.birthMonth, today)).toBe(c.profileAllowed);
  });

  it('has cases on both sides of every boundary', () => {
    expect(ageCases.cases.length).toBeGreaterThanOrEqual(20);
    expect(ageCases.cases.some((c) => c.ageForFormulas === null && c.profileAllowed)).toBe(true);
    expect(ageCases.cases.some((c) => !c.profileAllowed)).toBe(true);
  });
});

describe('age helpers', () => {
  it('the default options are the age measure\'s: 8 to 18 in half years', () => {
    expect(DEFAULT_AGE_OPTIONS[0]).toBe('8');
    expect(DEFAULT_AGE_OPTIONS[1]).toBe('8.5');
    expect(DEFAULT_AGE_OPTIONS[DEFAULT_AGE_OPTIONS.length - 1]).toBe('18');
    expect(DEFAULT_AGE_OPTIONS).toHaveLength(21);
  });

  it('floors the formula age to the half year', () => {
    const dec5 = localDate('2026-12-05');
    expect(halfYearAgeOn(2015, 5, dec5)).toBe(11.5); // 11 years 7 months → 11.5
    expect(formulaAgeOn(2015, 5, dec5, ['11', '11.5'])).toBe('11.5');
    expect(formulaAgeOn(2015, 5, dec5, ['11'])).toBeNull();
  });
});

// G1-C2's age examples (today 5 Dec 2026). Every case in age-cases.json runs above.
describe('the scorecard age examples (G1-C2)', () => {
  const dec5 = localDate('2026-12-05');

  it.each([[2012, 3, 14], [2015, 8, 11], [2017, 1, 9], [2020, 3, 6]])('born %i-%i → %i', (year, month, age) => {
    expect(ageOn(year, month, dec5)).toBe(age);
  });

  it('a birthday this month counts (from the 1st)', () => {
    expect(ageOn(2014, 12, dec5)).toBe(12);
    expect(ageOn(2014, 12, localDate('2026-12-01'))).toBe(12);
    expect(ageOn(2014, 12, localDate('2026-11-30'))).toBe(11);
  });

  it('6 is under the first age option: not used for ranking', () => {
    expect(isAgeOutOfRange(2020, 3, dec5)).toBe(true);
    expect(isAgeOutOfRange(2015, 8, dec5)).toBe(false);
  });
});
