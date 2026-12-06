// "Right child?" (G1-C2 rule; G1-C6 shows it): before a stamp saves, flag a value that looks like another child's.
// Generous on purpose: it only asks, it never blocks. One flag per stamp, by priority.
import { daysBetween, shortDate, type DateInput } from '../../domain/dates';
import { measureLabel, measureUnit } from '../../domain/measures';

import { MEASURE } from './events';
import type { Translate } from './translate';

export type RightChildKind = 'shrink' | 'tooFast' | 'bigChange' | 'wingVsHeight' | 'outsideAgeRange';

/** Highest first: a stamp gets only the first that applies (a wing span can raise the last two together). */
export const RIGHT_CHILD_PRIORITY: readonly RightChildKind[] = ['shrink', 'tooFast', 'bigChange', 'wingVsHeight', 'outsideAgeRange'];

export type RightChildInput = {
  /** Measure name (B2's). Only height, wing span and weight are checked. */
  measure: string;
  /** The value being stamped. */
  value: number;
  /** The athlete's whole-year age (AthleteView.age); null skips the age table. */
  age: number | null;
  /** The newest earlier value of this measure, if any. A missing date counts as today. */
  last?: { value: number; measuredOn: string | null } | null;
  /** The athlete's latest height, for a wing span. */
  latestHeight?: number | null;
  today: DateInput;
};

export type RightChildFlag = {
  kind: RightChildKind;
  measure: string;
  value: number;
  /** The last value and its date (shrink, tooFast, bigChange). */
  last: number | null;
  lastOn: string | null;
  /** |value − last| (shrink, tooFast, bigChange) or |value − latest height| (wingVsHeight). */
  diff: number | null;
  /** Latest height (wingVsHeight). */
  height: number | null;
  /** The athlete's age (outsideAgeRange). */
  age: number | null;
};

type Range = readonly [number, number];

/** Age table, both genders (G1-C2). Ages under 4 use 4; 18 and over use 18. */
export const AGE_TABLE: Readonly<Record<number, { height: Range; weight: Range }>> = {
  4: { height: [90, 118], weight: [12, 25] },
  5: { height: [95, 125], weight: [13, 29] },
  6: { height: [100, 132], weight: [15, 34] },
  7: { height: [105, 138], weight: [16, 40] },
  8: { height: [110, 144], weight: [18, 46] },
  9: { height: [114, 150], weight: [20, 52] },
  10: { height: [118, 156], weight: [22, 60] },
  11: { height: [122, 163], weight: [24, 68] },
  12: { height: [127, 170], weight: [26, 76] },
  13: { height: [132, 178], weight: [29, 85] },
  14: { height: [137, 186], weight: [32, 92] },
  15: { height: [141, 192], weight: [35, 98] },
  16: { height: [143, 196], weight: [38, 104] },
  17: { height: [144, 198], weight: [40, 108] },
  18: { height: [144, 200], weight: [42, 112] },
};

const DAYS_PER_MONTH = 30.44;
const SHRINK_CM = 2;
const GROWTH_CM = 3;
const GROWTH_CM_PER_MONTH = 1.5;
const WEIGHT_KG = 4;
const WEIGHT_KG_PER_MONTH = 1;
const WING_VS_HEIGHT_CM = 15;
const WING_TABLE_MARGIN_CM = 10;

/** The age table row for an age (clamped to 4..18). */
export function ageRow(age: number): { height: Range; weight: Range } {
  return AGE_TABLE[Math.min(18, Math.max(4, Math.floor(age)))];
}

const outside = (value: number, [min, max]: Range) => value < min || value > max;

/** Rounded to at most one decimal, without float noise (24.8, not 24.799999). */
const tidy = (n: number) => Math.round(n * 10) / 10;

export function checkRightChild(input: RightChildInput): RightChildFlag | null {
  const { measure, value, age, last, latestHeight, today } = input;
  if (!Number.isFinite(value)) return null;
  const isHeight = measure === MEASURE.height;
  const isWing = measure === MEASURE.wingSpan;
  const isWeight = measure === MEASURE.weight;
  if (!isHeight && !isWing && !isWeight) return null;

  const raised = new Map<RightChildKind, Partial<RightChildFlag>>();
  const hasLast = !!last && Number.isFinite(last.value);

  if (hasLast) {
    const days = last.measuredOn ? Math.max(0, daysBetween(last.measuredOn, today)) : 0;
    const months = days / DAYS_PER_MONTH;
    const at = { last: last.value, lastOn: last.measuredOn, diff: tidy(Math.abs(value - last.value)) };
    if (isHeight || isWing) {
      if (value < last.value - SHRINK_CM) raised.set('shrink', at);
      else if (value > last.value + GROWTH_CM + GROWTH_CM_PER_MONTH * months) raised.set('tooFast', at);
    } else if (Math.abs(value - last.value) > WEIGHT_KG + WEIGHT_KG_PER_MONTH * months) {
      raised.set('bigChange', at);
    }
  } else if (age !== null && Number.isFinite(age)) {
    const row = ageRow(age);
    const range: Range = isWeight ? row.weight : isWing ? [row.height[0] - WING_TABLE_MARGIN_CM, row.height[1] + WING_TABLE_MARGIN_CM] : row.height;
    if (outside(value, range)) raised.set('outsideAgeRange', { age });
  }

  if (isWing && latestHeight !== null && latestHeight !== undefined && Number.isFinite(latestHeight)) {
    const diff = Math.abs(value - latestHeight);
    if (diff > WING_VS_HEIGHT_CM) raised.set('wingVsHeight', { diff: tidy(diff), height: latestHeight });
  }

  const kind = RIGHT_CHILD_PRIORITY.find((k) => raised.has(k));
  if (!kind) return null;
  return { kind, measure, value, last: null, lastOn: null, diff: null, height: null, age: null, ...raised.get(kind) };
}

// ---------------------------------------------------------------------------------------------------- copy

const DEFAULTS: Record<string, string> = {
  shrink: '{{name}}’s last {{measure}} was {{last}} {{unit}}. {{value}} {{unit}} is {{diff}} {{unit}} less, and kids don’t shrink. Is this box for {{name}}?',
  tooFast: '{{name}}’s last {{measure}} was {{last}} {{unit}} on {{date}}. {{value}} {{unit}} is {{diff}} {{unit}} more since then. Is this box for {{name}}?',
  tooFastNoDate: '{{name}}’s last {{measure}} was {{last}} {{unit}}. {{value}} {{unit}} is {{diff}} {{unit}} more. Is this box for {{name}}?',
  bigChange: '{{name}}’s last {{measure}} was {{last}} {{unit}} on {{date}}. {{value}} {{unit}} is a big change since then. Is this box for {{name}}?',
  bigChangeNoDate: '{{name}}’s last {{measure}} was {{last}} {{unit}}. {{value}} {{unit}} is a big change. Is this box for {{name}}?',
  outsideAgeRange: '{{value}} {{unit}} is unusual for a {{age}}-year-old. Is this box for {{name}}?',
  outsideAgeRangeAn: '{{value}} {{unit}} is unusual for an {{age}}-year-old. Is this box for {{name}}?',
  wingVsHeight: '{{name}}’s height is {{height}} cm. A wing span of {{value}} cm is {{diff}} cm away from it. Is this box for {{name}}?',
};

/** "an 8-year-old", "an 11-year-old", "an 18-year-old"; "a" otherwise. */
const takesAn = (age: number) => age === 8 || age === 11 || age === 18 || (age >= 80 && age < 90);

/** The sentence under "Right child?" (static i18n `scorecard.rightChild.*`), names and units filled in. */
export function rightChildText(flag: RightChildFlag, name: string, t: Translate): string {
  let key: string = flag.kind;
  if ((flag.kind === 'tooFast' || flag.kind === 'bigChange') && !flag.lastOn) key = `${flag.kind}NoDate`;
  if (flag.kind === 'outsideAgeRange' && flag.age !== null && takesAn(flag.age)) key = 'outsideAgeRangeAn';
  return t(`scorecard.rightChild.${key}`, {
    defaultValue: DEFAULTS[key],
    name,
    measure: measureLabel(flag.measure, (k, o) => t(k, o)).toLocaleLowerCase('en'),
    unit: measureUnit(flag.measure),
    value: tidy(flag.value),
    last: flag.last ?? '',
    diff: flag.diff ?? '',
    height: flag.height ?? '',
    age: flag.age ?? '',
    date: flag.lastOn ? shortDate(flag.lastOn) : '',
  });
}
