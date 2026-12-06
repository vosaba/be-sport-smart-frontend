import { describe, expect, it } from 'vitest';

import { toAthlete } from '../../api/athletes';
import { StaticNamespace } from '../../constants/LocalizationConstants';
import type { AthleteDto } from '../../api/types';
import type { Athlete } from '../../domain/athlete';
import { ava, leo, mia } from '../../test/athleteFixtures';
import i18nForTests from '../../test/i18nForTests';

import { AthletesUnavailableError, measureAgainId, measureAgainItems, measureAgainSource } from './measureAgainSource';
import type { NotificationContext } from './types';

// Fixed clock: 5 Dec 2026 (G1-C7 tests). Fixtures: Ava's last height 5 Sep, Leo's and Mia's 12 Sep.
const TODAY = new Date(2026, 11, 5, 12);
const t = (key: string, options?: Record<string, unknown>) => i18nForTests.t(key, { ns: StaticNamespace, ...options }) as string;
const athletes: Athlete[] = [leo, mia, ava].map((a) => toAthlete(a.athlete as AthleteDto, a.latest));

const withHeight = (a: Athlete, lastHeightOn: string | null): Athlete => ({ ...a, latest: { ...a.latest, lastHeightOn } });
const ctx = (list: Athlete[], extra: Partial<NotificationContext> = {}): NotificationContext => ({
  parentUserId: 'parent-a', athletes: list, athletesStatus: 'ready', remeasureAfterDays: 90, today: TODAY, t, ...extra,
});

describe('"Time to measure again" rule (remeasureAfterDays 90, 5 Dec 2026)', () => {
  it('Ava, last height 5 Sep: one item; Leo and Mia (12 Sep) none', () => {
    const items = measureAgainItems(ctx(athletes));
    expect(items).toEqual([{
      id: 'measure-again:ava-id:2026-09-05',
      athleteId: 'ava-id',
      kind: 'measureAgain',
      title: 'Time to measure Ava again',
      body: 'Her last height is from 5 Sep. Kids grow; the card should too.',
      date: '2026-12-04',
      target: { path: '/scorecard', entrySlip: { measure: 'height' } },
    }]);
  });

  it('no height, no item', () => {
    expect(measureAgainItems(ctx([withHeight(athletes[2], null)]))).toEqual([]);
  });

  it('due at exactly the interval, not a day before', () => {
    const due = withHeight(athletes[2], '2026-09-06'); // + 90 = 5 Dec
    const notYet = withHeight(athletes[2], '2026-09-07'); // + 90 = 6 Dec
    expect(measureAgainItems(ctx([due]))).toHaveLength(1);
    expect(measureAgainItems(ctx([notYet]))).toEqual([]);
  });

  it('takes the interval from GetAthletes, with no constant of its own', () => {
    expect(measureAgainItems(ctx(athletes, { remeasureAfterDays: 80 })).map((i) => i.athleteId)).toEqual(['leo-id', 'mia-id', 'ava-id']);
    expect(measureAgainItems(ctx(athletes, { remeasureAfterDays: 120 }))).toEqual([]);
  });

  it('the id changes with a new lastHeightOn (a new height retires the old item)', () => {
    const before = measureAgainItems(ctx([withHeight(athletes[2], '2026-09-05')]))[0];
    const after = measureAgainItems(ctx([withHeight(athletes[2], '2026-09-01')]))[0];
    expect(before.id).toBe(measureAgainId('ava-id', '2026-09-05'));
    expect(after.id).toBe('measure-again:ava-id:2026-09-01');
    expect(after.id).not.toBe(before.id);
  });

  it('pronouns from the gender: his, and their without one', () => {
    const leoDue = withHeight(athletes[0], '2026-08-01');
    expect(measureAgainItems(ctx([leoDue]))[0].body).toBe('His last height is from 1 Aug. Kids grow; the card should too.');
    const unknown = { ...leoDue, gender: undefined as unknown as Athlete['gender'] };
    expect(measureAgainItems(ctx([unknown]))[0].body).toMatch(/^Their last height/);
  });

  it('no name in the target', () => {
    for (const item of measureAgainItems(ctx(athletes, { remeasureAfterDays: 1 }))) {
      expect(item.target.path).not.toMatch(/Leo|Mia|Ava/i);
    }
  });

  it('the source fails (not "nothing yet") while the athlete list failed to load', async () => {
    await expect(measureAgainSource.load(ctx(athletes, { athletesStatus: 'error' }))).rejects.toBeInstanceOf(AthletesUnavailableError);
    await expect(measureAgainSource.load(ctx(athletes))).resolves.toHaveLength(1);
  });
});
