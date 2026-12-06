import { describe, expect, it } from 'vitest';

import { ageInMonths, ageOn, halfYearAgeOn } from './age';

const dec5 = new Date(2026, 11, 5, 12);

describe('age from birth month and year', () => {
  it('counts from the first day of the birth month', () => {
    expect(ageInMonths(2017, 1, new Date(2026, 1, 7))).toBe(109); // G3: born Jan 2017, 7 Feb 2026 → 9 y 1 m
    expect(ageOn(2012, 3, dec5)).toBe(14); // Leo
    expect(ageOn(2015, 8, dec5)).toBe(11); // Mia
    expect(ageOn(2017, 1, dec5)).toBe(9); // Ava
    expect(ageOn(2015, 12, dec5)).toBe(11); // birthday month counts
    expect(ageOn(2016, 1, dec5)).toBe(10);
  });

  it('floors the formula age to the half year', () => {
    expect(halfYearAgeOn(2015, 5, dec5)).toBe(11.5); // 11 years 7 months → 11.5
    expect(halfYearAgeOn(2015, 8, dec5)).toBe(11); // 11 years 4 months
    expect(halfYearAgeOn(2012, 3, dec5)).toBe(14.5);
  });
});
