import { describe, expect, it } from 'vitest';

import i18nForTests from '../../test/i18nForTests';
import { NO_COMBINE_DAY, type CombineDayStatus } from '../combine-day/combineDayStatus';
import { AVA, AVA_LATEST, coachValues, DESIGN_MEASURES, LEO, LEO_LATEST, MIA, MIA_LATEST, TODAY } from '../scorecard/__fixtures__/designStates';
import { MEASURE } from '../scorecard/events';
import { buildScorecard } from '../scorecard/model';
import type { Translate } from '../scorecard/translate';

import { countInWords, nextStep, nextStepCopy } from './nextStep';

// G4-C5's next step per athlete: first match wins (rows 1 to 5). Design sample states (d_card.py) on a fixed today.
const t: Translate = (key, options) => i18nForTests.t(key, options ?? {}) as string;

const model = (latest = MIA_LATEST, status: CombineDayStatus = NO_COMBINE_DAY) =>
  buildScorecard({ measures: DESIGN_MEASURES, latest, athlete: MIA, combineDayStatus: status, today: TODAY });

const step = (latest = MIA_LATEST, status: CombineDayStatus = NO_COMBINE_DAY, lastHeightOn: string | null = '2026-09-12') =>
  nextStep({ model: model(latest, status), lastHeightOn, remeasureAfterDays: 90, today: TODAY });

const copy = (s: ReturnType<typeof step>, who = MIA) => nextStepCopy(s, { name: who.name ?? '', gender: who.gender }, t);

describe('nextStep: which row', () => {
  it('row 1, Ava: 5 home boxes left, 1 “not sure” → Open Ava’s scorecard', () => {
    const s = step(AVA_LATEST);
    expect(s).toEqual({ kind: 'fillHome', left: 5, notSure: 1 });
    expect(copy(s, AVA)).toEqual({
      title: 'Fill the home boxes',
      text: '5 home boxes left, 1 “not sure”. About ten minutes with a tape measure.',
      badge: null, phoneText: null,
      action: { kind: 'scorecard', text: 'Open Ava’s scorecard' },
    });
  });

  it('row 1 wording without “not sure” and for one box', () => {
    expect(copy({ kind: 'fillHome', left: 1, notSure: 0 }).text).toBe('1 home box left. About ten minutes with a tape measure.');
    expect(copy({ kind: 'fillHome', left: 3, notSure: 2 }).text).toBe('3 home boxes left, 2 “not sure”. About ten minutes with a tape measure.');
  });

  it('row 2 (not drawn, new copy): the height is older than remeasureAfterDays → “Measure Mia again.”', () => {
    const s = step(MIA_LATEST, NO_COMBINE_DAY, '2026-09-05');
    expect(s).toEqual({ kind: 'measureAgain', lastHeightOn: '2026-09-05' });
    expect(copy(s)).toMatchObject({ title: 'Measure Mia again', text: 'Her last height is from 5 Sep.', action: { kind: 'scorecard', text: 'Open Mia’s scorecard' } });
    expect(copy(s, LEO).text).toBe('His last height is from 5 Sep.');
    // 90 days exactly is due; 89 is not; no height is never due.
    expect(step(MIA_LATEST, NO_COMBINE_DAY, '2026-09-06').kind).toBe('measureAgain');
    expect(step(MIA_LATEST, NO_COMBINE_DAY, '2026-09-07').kind).toBe('requestCombineDay');
    expect(step(MIA_LATEST, NO_COMBINE_DAY, null).kind).toBe('requestCombineDay');
  });

  it('row 1 wins over row 2 (Ava in the seed: due, but boxes left)', () => {
    expect(step(AVA_LATEST, NO_COMBINE_DAY, '2026-08-01').kind).toBe('fillHome');
  });

  it('row 3, Mia: requested on 5 Dec; booked (13 Mar); results pending', () => {
    const requested = step(MIA_LATEST, { ...NO_COMBINE_DAY, state: 'requested', requestedOn: '2026-12-05' });
    expect(requested).toEqual({ kind: 'combineDay', phase: 'requested', date: '2026-12-05' });
    expect(copy(requested)).toEqual({
      title: null,
      text: 'Combine Day requested on 5 Dec. We’ll contact you within 2 days.',
      badge: 'Requested', phoneText: 'We’ll contact you.',
      action: { kind: 'viewRequest', text: 'View request' },
    });
    const booked = step(MIA_LATEST, { ...NO_COMBINE_DAY, state: 'confirmed', scheduledOn: '2027-03-13' });
    expect(copy(booked)).toMatchObject({ badge: 'Booked', text: 'Booked for Sat 13 Mar.', phoneText: 'Sat 13 Mar.' });
    const pending = step(MIA_LATEST, { ...NO_COMBINE_DAY, state: 'confirmed', scheduledOn: '2027-03-13', resultsPending: true });
    expect(copy(pending)).toMatchObject({ badge: 'Results soon', text: 'Measured 13 Mar. Results are on their way.', phoneText: 'Results on their way.' });
    // Asked to move: still requested.
    expect(step(MIA_LATEST, { ...NO_COMBINE_DAY, state: 'requested', requestedOn: '2026-12-05', askedToMove: true }).kind).toBe('combineDay');
  });

  it('row 4, Leo: every home box filled, two say “not sure” → gold Request Combine Day; Mia with no request too', () => {
    const s = step(LEO_LATEST);
    expect(s).toEqual({ kind: 'requestCombineDay', notSure: 2, facilityPoints: 35 });
    expect(copy(s, LEO)).toEqual({
      title: 'Request Combine Day',
      text: 'Every home box is filled; two say “not sure”. The three timed events add the last 35 points.',
      badge: null, phoneText: null,
      action: { kind: 'request', text: 'Request Combine Day' },
    });
    expect(step(MIA_LATEST).kind).toBe('requestCombineDay');
    expect(copy({ kind: 'requestCombineDay', notSure: 1, facilityPoints: 35 }).text).toBe('Every home box is filled; one says “not sure”. The three timed events add the last 35 points.');
    expect(copy({ kind: 'requestCombineDay', notSure: 0, facilityPoints: 35 }).text).toBe('Every home box is filled. The three timed events add the last 35 points.');
  });

  it('row 5 (not drawn, new copy): every box stamped, coach values in T → no action', () => {
    const latest = { ...MIA_LATEST, ...coachValues({ [MEASURE.shuttleRun]: '11.8', [MEASURE.throw]: '52', [MEASURE.kick]: '61' }, '2026-11-20') };
    const s = step(latest);
    expect(s).toEqual({ kind: 'allStamped' });
    expect(copy(s)).toEqual({ title: 'Every box is stamped', text: 'We’ll remind you when it’s time to measure again.', badge: null, phoneText: null, action: null });
  });

  it('counts “not sure” in words up to ten', () => {
    expect([1, 2, 10, 11].map((n) => countInWords(n, t))).toEqual(['one', 'two', 'ten', '11']);
  });
});
