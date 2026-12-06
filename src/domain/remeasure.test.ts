import { describe, expect, it } from 'vitest';

import { remeasureDue } from './remeasure';

describe('remeasureDue', () => {
  const lastHeightOn = '2026-09-05';

  it('last height 5 Sep 2026 with 90 days → due on 4 Dec 2026', () => {
    expect(remeasureDue({ lastHeightOn, remeasureAfterDays: 90, today: '2026-12-05' })).toEqual({ due: true, dueOn: '2026-12-04' });
  });

  it('due on the day itself, not before', () => {
    expect(remeasureDue({ lastHeightOn, remeasureAfterDays: 90, today: '2026-12-04' })).toEqual({ due: true, dueOn: '2026-12-04' });
    expect(remeasureDue({ lastHeightOn, remeasureAfterDays: 90, today: '2026-12-03' })).toEqual({ due: false, dueOn: '2026-12-04' });
  });

  it('takes the browser’s today as a Date (its local day)', () => {
    expect(remeasureDue({ lastHeightOn, remeasureAfterDays: 90, today: new Date(2026, 11, 5, 0, 30) }).due).toBe(true);
    expect(remeasureDue({ lastHeightOn, remeasureAfterDays: 90, today: new Date(2026, 11, 3, 23, 30) }).due).toBe(false);
  });

  it('uses the interval it is given (from GetAthletes), not a constant', () => {
    expect(remeasureDue({ lastHeightOn, remeasureAfterDays: 120, today: '2026-12-05' })).toEqual({ due: false, dueOn: '2027-01-03' });
  });

  it('no height → not due', () => {
    expect(remeasureDue({ lastHeightOn: null, remeasureAfterDays: 90, today: '2026-12-05' })).toEqual({ due: false, dueOn: null });
    expect(remeasureDue({ lastHeightOn: undefined, remeasureAfterDays: 90, today: '2026-12-05' })).toEqual({ due: false, dueOn: null });
  });
});
