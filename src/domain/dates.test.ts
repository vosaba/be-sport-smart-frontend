import { describe, expect, it } from 'vitest';

import { addDays, daysBetween, isIsoDate, isoDate, localDate, longDate, monthYear, shortDate, shortDateYear, weekdayShortDate } from './dates';

describe('dates', () => {
  it('adds and counts days across month, year and daylight-saving changes', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(daysBetween('2026-09-12', '2026-12-05')).toBe(84);
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-12-05', '2026-09-12')).toBe(-84);
  });

  it('formats the scorecard’s dates', () => {
    expect(shortDate('2026-12-05')).toBe('5 Dec');
    expect(shortDate('2026-09-12')).toBe('12 Sep');
    expect(longDate('2026-12-05')).toBe('5 December');
    expect(weekdayShortDate('2027-03-13')).toBe('Sat 13 Mar');
  });

  it('formats a birth month and year (Family cards)', () => {
    expect(monthYear(2012, 3)).toBe('March 2012');
    expect(monthYear(2015, 8)).toBe('August 2015');
  });

  it('reads a Date as its local day', () => {
    expect(isoDate(new Date(2026, 11, 5, 23, 59))).toBe('2026-12-05');
    expect(isoDate(localDate('2026-12-05'))).toBe('2026-12-05');
    expect(() => isoDate('5 Dec 2026')).toThrow(RangeError);
  });
  it('formats the slip’s "For 5 Sep 2026" date and checks ISO dates', () => {
    expect(shortDateYear('2026-09-05')).toBe('5 Sep 2026');
    expect(isIsoDate('2026-12-05')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('2026-12-5')).toBe(false);
    expect(isIsoDate(undefined)).toBe(false);
  });
});
