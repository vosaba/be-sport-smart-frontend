import { describe, expect, it } from 'vitest';

import { itemDay, timeLabel } from './timeLabel';

const TODAY = new Date(2026, 11, 5, 12); // Saturday 5 Dec 2026

describe('the item time label', () => {
  it('"Today", the weekday within 6 days, else the date', () => {
    expect(timeLabel('2026-12-05', TODAY)).toBe('Today');
    expect(timeLabel('2026-12-04', TODAY)).toBe('Fri');
    expect(timeLabel('2026-12-02', TODAY)).toBe('Wed');
    expect(timeLabel('2026-11-29', TODAY)).toBe('Sun');
    expect(timeLabel('2026-11-28', TODAY)).toBe('28 Nov');
    expect(timeLabel('2026-09-05', TODAY)).toBe('5 Sep');
  });

  it('a day after today reads as its date', () => {
    expect(timeLabel('2026-12-07', TODAY)).toBe('7 Dec');
  });

  it('server date-times count by the local day', () => {
    const local = new Date(2026, 11, 5, 9, 30);
    expect(itemDay(local.toISOString())).toBe('2026-12-05');
    expect(timeLabel(local.toISOString(), TODAY)).toBe('Today');
  });
});
