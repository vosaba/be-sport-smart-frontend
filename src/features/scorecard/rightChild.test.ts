import { describe, expect, it } from 'vitest';

import i18nForTests from '../../test/i18nForTests';

import { SEP_12, TODAY } from './__fixtures__/designStates';
import { MEASURE } from './events';
import { ageRow, checkRightChild, rightChildText, type RightChildInput } from './rightChild';
import type { Translate } from './translate';

const t: Translate = (key, options) => i18nForTests.t(key, options ?? {}) as string;

const check = (over: Partial<RightChildInput> & Pick<RightChildInput, 'measure' | 'value'>) =>
  checkRightChild({ age: 11, today: TODAY, ...over });

// Mia, 11: last height 148 on 12 Sep 2026; today 5 Dec 2026 (84 days, 2.76 months).
const miaHeight = (value: number) => check({ measure: MEASURE.height, value, last: { value: 148, measuredOn: SEP_12 } });
// Leo, 14: last weight 58 on 12 Sep 2026.
const leoWeight = (value: number) => check({ measure: MEASURE.weight, value, age: 14, last: { value: 58, measuredOn: SEP_12 } });
// Noah, 6, no last height.
const noahHeight = (value: number) => check({ measure: MEASURE.height, value, age: 6 });

describe('checkRightChild', () => {
  it('Mia height: 136 → shrink (diff 12); 147 → null; 155 → null; 156 → tooFast', () => {
    expect(miaHeight(136)).toEqual({ kind: 'shrink', measure: MEASURE.height, value: 136, last: 148, lastOn: SEP_12, diff: 12, height: null, age: null });
    expect(miaHeight(147)).toBeNull();
    expect(miaHeight(146)).toBeNull(); // exactly last − 2 cm
    expect(miaHeight(155)).toBeNull();
    expect(miaHeight(156)).toMatchObject({ kind: 'tooFast', diff: 8, last: 148, lastOn: SEP_12 });
  });

  it('Leo weight: 64 → null; 65 → bigChange; a loss counts too', () => {
    expect(leoWeight(64)).toBeNull();
    expect(leoWeight(65)).toMatchObject({ kind: 'bigChange', diff: 7, last: 58, lastOn: SEP_12 });
    expect(leoWeight(51)).toMatchObject({ kind: 'bigChange', diff: 7 });
    expect(leoWeight(52)).toBeNull();
  });

  it('Noah, 6, no last height: 120 → null; 140 → outsideAgeRange', () => {
    expect(noahHeight(120)).toBeNull();
    expect(noahHeight(140)).toMatchObject({ kind: 'outsideAgeRange', age: 6, value: 140, last: null });
    expect(noahHeight(99)).toMatchObject({ kind: 'outsideAgeRange' });
    expect(noahHeight(100)).toBeNull();
    expect(noahHeight(132)).toBeNull();
  });

  it('weight without a last value uses the weight table', () => {
    expect(check({ measure: MEASURE.weight, value: 34, age: 6 })).toBeNull();
    expect(check({ measure: MEASURE.weight, value: 35, age: 6 })).toMatchObject({ kind: 'outsideAgeRange' });
  });

  it('Ava wing span 160 with height 135.2 → wingVsHeight', () => {
    expect(check({ measure: MEASURE.wingSpan, value: 160, age: 9, latestHeight: 135.2 }))
      .toMatchObject({ kind: 'wingVsHeight', diff: 24.8, height: 135.2 });
    expect(check({ measure: MEASURE.wingSpan, value: 150, age: 9, latestHeight: 135.2 })).toBeNull();
  });

  it('wing span with a last value: as height, plus wingVsHeight; shrink wins', () => {
    const last = { value: 151, measuredOn: SEP_12 };
    expect(check({ measure: MEASURE.wingSpan, value: 150, last, latestHeight: 148 })).toBeNull();
    expect(check({ measure: MEASURE.wingSpan, value: 148, last, latestHeight: 148 })).toMatchObject({ kind: 'shrink', diff: 3 });
    expect(check({ measure: MEASURE.wingSpan, value: 130, last, latestHeight: 148 })).toMatchObject({ kind: 'shrink', diff: 21 });
    expect(check({ measure: MEASURE.wingSpan, value: 165, last: { value: 160, measuredOn: TODAY }, latestHeight: 148 }))
      .toMatchObject({ kind: 'tooFast' });
    // With a last value the age table is not used.
    expect(check({ measure: MEASURE.wingSpan, value: 175, age: 6, last: { value: 174, measuredOn: SEP_12 } })).toBeNull();
  });

  it('wing span without a last value: height table widened by 10 cm each way', () => {
    expect(check({ measure: MEASURE.wingSpan, value: 90, age: 6 })).toBeNull();
    expect(check({ measure: MEASURE.wingSpan, value: 142, age: 6 })).toBeNull();
    expect(check({ measure: MEASURE.wingSpan, value: 143, age: 6 })).toMatchObject({ kind: 'outsideAgeRange' });
  });

  it('Noah, 6, wing span 175 with height 120 and no last wing span: wingVsHeight wins over outsideAgeRange', () => {
    expect(check({ measure: MEASURE.wingSpan, value: 175, age: 6, latestHeight: 120 })).toMatchObject({ kind: 'wingVsHeight', diff: 55, height: 120 });
  });

  it('resting pulse (and any other measure) is never flagged', () => {
    expect(check({ measure: MEASURE.restingPulse, value: 300, last: { value: 60, measuredOn: SEP_12 } })).toBeNull();
    expect(check({ measure: MEASURE.restingPulse, value: 1 })).toBeNull();
    expect(check({ measure: MEASURE.longJump, value: 900 })).toBeNull();
  });

  it('age 3 uses the 4 row, age 25 the 18+ row', () => {
    expect(ageRow(3)).toEqual(ageRow(4));
    expect(ageRow(25)).toEqual(ageRow(18));
    expect(check({ measure: MEASURE.height, value: 89, age: 3 })).toMatchObject({ kind: 'outsideAgeRange', age: 3 });
    expect(check({ measure: MEASURE.height, value: 90, age: 3 })).toBeNull();
    expect(check({ measure: MEASURE.height, value: 200, age: 25 })).toBeNull();
    expect(check({ measure: MEASURE.height, value: 201, age: 25 })).toMatchObject({ kind: 'outsideAgeRange', age: 25 });
  });

  it('allows more growth the longer it has been', () => {
    const lastYear = { value: 140, measuredOn: '2025-12-05' }; // 365 days ≈ 12 months → up to 140 + 3 + 18 = 161
    expect(check({ measure: MEASURE.height, value: 160, last: lastYear })).toBeNull();
    expect(check({ measure: MEASURE.height, value: 162, last: lastYear })).toMatchObject({ kind: 'tooFast' });
  });

  it('a last value without a date counts as today; no age and no last value: no check', () => {
    expect(check({ measure: MEASURE.height, value: 152, last: { value: 148, measuredOn: null } })).toMatchObject({ kind: 'tooFast', lastOn: null });
    expect(check({ measure: MEASURE.height, value: 400, age: null })).toBeNull();
    expect(check({ measure: MEASURE.height, value: Number.NaN })).toBeNull();
  });

  it('takes today as a Date too', () => {
    expect(check({ measure: MEASURE.height, value: 156, last: { value: 148, measuredOn: SEP_12 }, today: new Date(2026, 11, 5, 9) }))
      .toMatchObject({ kind: 'tooFast' });
  });
});

describe('rightChildText', () => {
  it('shrink: the design’s line', () => {
    expect(rightChildText(miaHeight(136)!, 'Mia', t))
      .toBe('Mia’s last height was 148 cm. 136 cm is 12 cm less, and kids don’t shrink. Is this box for Mia?');
  });

  it('tooFast, with and without a date', () => {
    expect(rightChildText(miaHeight(156)!, 'Mia', t))
      .toBe('Mia’s last height was 148 cm on 12 Sep. 156 cm is 8 cm more since then. Is this box for Mia?');
    const undated = check({ measure: MEASURE.height, value: 152, last: { value: 148, measuredOn: null } })!;
    expect(rightChildText(undated, 'Mia', t)).toBe('Mia’s last height was 148 cm. 152 cm is 4 cm more. Is this box for Mia?');
  });

  it('bigChange', () => {
    expect(rightChildText(leoWeight(65)!, 'Leo', t))
      .toBe('Leo’s last weight was 58 kg on 12 Sep. 65 kg is a big change since then. Is this box for Leo?');
  });

  it('outsideAgeRange, with "a" or "an"', () => {
    expect(rightChildText(noahHeight(140)!, 'Noah', t)).toBe('140 cm is unusual for a 6-year-old. Is this box for Noah?');
    expect(rightChildText(check({ measure: MEASURE.height, value: 200, age: 8 })!, 'Ava', t))
      .toBe('200 cm is unusual for an 8-year-old. Is this box for Ava?');
    expect(rightChildText(check({ measure: MEASURE.weight, value: 10, age: 11 })!, 'Mia', t))
      .toBe('10 kg is unusual for an 11-year-old. Is this box for Mia?');
  });

  it('wingVsHeight', () => {
    expect(rightChildText(check({ measure: MEASURE.wingSpan, value: 160, age: 9, latestHeight: 135.2 })!, 'Ava', t))
      .toBe('Ava’s height is 135.2 cm. A wing span of 160 cm is 24.8 cm away from it. Is this box for Ava?');
  });

  it('a wing span in the sentence reads "wing span"', () => {
    const flag = check({ measure: MEASURE.wingSpan, value: 130, last: { value: 151, measuredOn: SEP_12 } })!;
    expect(rightChildText(flag, 'Mia', t)).toBe('Mia’s last wing span was 151 cm. 130 cm is 21 cm less, and kids don’t shrink. Is this box for Mia?');
  });
});
