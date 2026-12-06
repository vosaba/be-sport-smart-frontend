// Growth (G3-C1): the pure calculations behind the Growth page and its height chart. No React, no clock: callers
// pass today. Ages follow G1's rule (src/domain/age.ts: the birthday is the 1st of the birth month) and "time to
// measure again" is G1's one rule (src/domain/remeasure.ts); nothing here keeps a second copy of either.
// Words come from the static namespace (`growth.*`, `common.numberWords.*`) through the `t` callers pass; the English
// defaults below are the same words.
import { ageInMonths, ageInYearsExact } from './age';
import type { HistoryRow, LatestValue, MetricName } from './athlete';
import { isoDate, localDate, type DateInput } from './dates';
import { numberWord } from './numberWords';
import type { RemeasureDue } from './remeasure';
import { defaultsOnly, type Translate } from './translate';

/** B2's measure names (the same strings as the scorecard's MEASURE.height and MEASURE.weight). */
export const HEIGHT_MEASURE = 'height';
export const WEIGHT_MEASURE = 'weight';

/** 18 years in months: projections stop here (G3 "adult"). */
export const MONTHS_AT_18 = 216;
/** Under six months to 18 the velocity's divisor makes the number meaningless (17 y 6 m and later: no velocity). */
export const VELOCITY_LAST_MONTH = MONTHS_AT_18 - 6;

export type Birth = { birthYear: number; birthMonth: number };

/** One measured height, one per day, oldest first. */
export interface HeightPoint {
  /** YYYY-MM-DD, the parent's local date. */
  date: string;
  /** The value as saved ("148" stays 148; show it with String(cm), never toFixed). */
  cm: number;
  /** Whole months of age on that date (the log's "9 y 8 m"). */
  ageMonths: number;
  /** Age in years to the day (the chart's x). */
  ageYears: number;
  source: 'Home' | 'Coach';
}

// ------------------------------------------------------------------------------------------------ numbers

const numberOf = (value: string | null | undefined): number | null => {
  if (value === null || value === undefined || value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/** A metric as a number, or null when missing or not a finite number. */
export const finiteOrNull = (n: number | null | undefined): number | null =>
  (n === null || n === undefined || !Number.isFinite(n) ? null : n);

/** One decimal without float noise (1.9, not 1.9000000000000057). */
export const oneDecimal = (n: number): number => Math.round(n * 10) / 10;

/** "+1.4", "−0.3" (a real minus sign), "0.0": a difference, always one decimal. */
export function signedCm(cm: number): string {
  const r = oneDecimal(cm);
  if (r > 0) return `+${r.toFixed(1)}`;
  if (r < 0) return `−${Math.abs(r).toFixed(1)}`;
  return '0.0';
}

// ------------------------------------------------------------------------------------------------ age

/** 116 → "9 y 8 m" (static i18n `growth.age`). */
export function formatAge(months: number, t: Translate = defaultsOnly): string {
  const years = Math.floor(months / 12);
  return t('growth.age', { defaultValue: '{{years}} y {{months}} m', years, months: months - years * 12 });
}

// ------------------------------------------------------------------------------------------------ heights

/**
 * The measured heights: height rows with a value (rows with a notation, Not sure or Didn't test, are skipped, as B2's
 * `lastHeightOn` skips them), one per day (the newest `createdAt` wins), oldest first.
 */
export function heightPoints(history: readonly HistoryRow[], birth: Birth): HeightPoint[] {
  const byDay = new Map<string, HistoryRow>();
  for (const row of history) {
    if (row.measure !== HEIGHT_MEASURE || row.notation || numberOf(row.value) === null) continue;
    const kept = byDay.get(row.measuredOn);
    if (!kept || row.createdAt > kept.createdAt) byDay.set(row.measuredOn, row);
  }
  return [...byDay.values()]
    .sort((a, b) => (a.measuredOn < b.measuredOn ? -1 : a.measuredOn > b.measuredOn ? 1 : 0))
    .map((row) => heightPoint(row.measuredOn, numberOf(row.value)!, row.source, birth));
}

export function heightPoint(date: string, cm: number, source: 'Home' | 'Coach', birth: Birth): HeightPoint {
  const day = localDate(date);
  return {
    date,
    cm,
    ageMonths: ageInMonths(birth.birthYear, birth.birthMonth, day),
    ageYears: ageInYearsExact(birth.birthYear, birth.birthMonth, day),
    source,
  };
}

/** Calendar months from one date to another (7 Feb → 6 Jun is 4; within one month 0). */
export function monthsBetween(from: DateInput, to: DateInput): number {
  const [fy, fm] = isoDate(from).split('-').map(Number);
  const [ty, tm] = isoDate(to).split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

export type Change = { cm: number; months: number };

/** The change from the previous height to this one; null for the first height. */
export function changeBetween(previous: Pick<HeightPoint, 'date' | 'cm'> | null | undefined, current: Pick<HeightPoint, 'date' | 'cm'>): Change | null {
  if (!previous) return null;
  return { cm: oneDecimal(current.cm - previous.cm), months: monthsBetween(previous.date, current.date) };
}

/**
 * The log's "since the last one": "+1.4 cm in 3 months", "+0.4 cm this month", "+0.5 cm in 1 month", "first height".
 * A fall reads plainly ("−0.3 cm in 2 months"), never as a warning. `short` gives the phone list's "+1.4 cm".
 */
export function changeText(change: Change | null, t: Translate = defaultsOnly, { short = false }: { short?: boolean } = {}): string {
  if (!change) return t('growth.change.first', { defaultValue: 'first height' });
  const cm = signedCm(change.cm);
  if (short) return t('growth.change.short', { defaultValue: '{{cm}} cm', cm });
  if (change.months <= 0) return t('growth.change.thisMonth', { defaultValue: '{{cm}} cm this month', cm });
  if (change.months === 1) return t('growth.change.oneMonth', { defaultValue: '{{cm}} cm in 1 month', cm });
  return t('growth.change.months', { defaultValue: '{{cm}} cm in {{months}} months', cm, months: change.months });
}

export type SinceFirst = {
  /** The first height's date (the overlay's "Since 7 Feb"). */
  fromDate: string;
  /** Latest minus first, one decimal. */
  cm: number;
  /** Calendar months from the first height to the latest. */
  months: number;
  /** Heights counted (two or more). */
  count: number;
};

/** From the first height to the latest; null under two heights. */
export function sinceFirst(points: readonly Pick<HeightPoint, 'date' | 'cm'>[]): SinceFirst | null {
  if (points.length < 2) return null;
  const first = points[0];
  const last = points[points.length - 1];
  return { fromDate: first.date, cm: oneDecimal(last.cm - first.cm), months: monthsBetween(first.date, last.date), count: points.length };
}

/** "three heights in seven months", "two heights in one month", "two heights this month". */
export function sinceWords(since: SinceFirst, t: Translate = defaultsOnly): string {
  const count = numberWord(since.count, t);
  if (since.months <= 0) return t('growth.since.thisMonth', { defaultValue: '{{count}} heights this month', count });
  if (since.months === 1) return t('growth.since.oneMonth', { defaultValue: '{{count}} heights in one month', count });
  return t('growth.since.months', { defaultValue: '{{count}} heights in {{months}} months', count, months: numberWord(since.months, t) });
}

/** "+3.3 cm": the overlay's "Since" number. */
export function sinceCm(since: SinceFirst, t: Translate = defaultsOnly): string {
  return t('growth.change.short', { defaultValue: '{{cm}} cm', cm: signedCm(since.cm) });
}

// ------------------------------------------------------------------------------------------------ estimates

/**
 * Growth velocity: the average gain per year from the latest height to 18 on the projected path (the dashed line's
 * slope), one decimal: (heightAt18 − latestCm) / (18 − ageMonthsAtLatest / 12). Deliberately not today's widget
 * (whole-year age as typed, two decimals). Null when a value is missing, at 17 y 6 m or later, or below 0.
 */
export function growthVelocity(heightAt18: number | null | undefined, latestCm: number | null | undefined, ageMonthsAtLatest: number | null | undefined): number | null {
  const end = finiteOrNull(heightAt18);
  const cm = finiteOrNull(latestCm);
  const months = finiteOrNull(ageMonthsAtLatest);
  if (end === null || cm === null || months === null || months >= VELOCITY_LAST_MONTH) return null;
  const perYear = (end - cm) / (18 - months / 12);
  if (perYear < 0) return null;
  return oneDecimal(perYear);
}

/** The projected height at 18 in whole centimetres ("about 163"); null without one. */
export function aboutCm(heightAt18: number | null | undefined): number | null {
  const n = finiteOrNull(heightAt18);
  return n === null ? null : Math.round(n);
}

/** The header's "From her latest height and weight · {date}": the later of the two dates (YYYY-MM-DD), or null. */
export function basedOnDate(latestHeight: { date: string | null } | null | undefined, latestWeight: { date: string | null } | null | undefined): string | null {
  const dates = [latestHeight?.date, latestWeight?.date].filter((d): d is string => !!d);
  if (!dates.length) return null;
  return dates.reduce((a, b) => (b > a ? b : a));
}

// ------------------------------------------------------------------------------------------------ latest values

/** A latest value as a number with its date; null for notations, profile values and blanks. */
export function latestNumber(latest: Record<string, LatestValue> | null | undefined, measure: string, today: DateInput): { value: number; date: string; source: 'Home' | 'Coach' } | null {
  const row = latest?.[measure];
  if (!row || row.notation || row.source === 'Profile') return null;
  const value = numberOf(row.value);
  if (value === null) return null;
  return { value, date: row.measuredOn ?? isoDate(today), source: row.source };
}

// ------------------------------------------------------------------------------------------------ state

export type GrowthKind = 'noHeight' | 'oneHeight' | 'history';

export type GrowthMetrics = { bmi: number | null; bmiAt18: number | null; heightAt18: number | null };

export interface GrowthState {
  kind: GrowthKind;
  /** No weight yet: BMI shows "needs weight". */
  noWeight: boolean;
  /** 18 or older today: projections stop. */
  adult: boolean;
  /** G1-C2's remeasureDue result; null for guests (and for the shared link). */
  remeasure: RemeasureDue | null;
  /** The latest height (or, without one, today) is 17 y 6 m or later: velocity "not available yet". */
  velocityTooClose: boolean;
  heightAt18Missing: boolean;
  bmiMissing: boolean;
  bmiAt18Missing: boolean;
}

export type GrowthStateInput = {
  heights: readonly Pick<HeightPoint, 'ageMonths'>[];
  hasWeight: boolean;
  metrics: GrowthMetrics;
  /** Age in whole months today. */
  ageMonthsToday: number;
  remeasure: RemeasureDue | null;
};

export function growthState({ heights, hasWeight, metrics, ageMonthsToday, remeasure }: GrowthStateInput): GrowthState {
  const latestAge = heights.length ? heights[heights.length - 1].ageMonths : ageMonthsToday;
  return {
    kind: heights.length === 0 ? 'noHeight' : heights.length === 1 ? 'oneHeight' : 'history',
    noWeight: !hasWeight,
    adult: ageMonthsToday >= MONTHS_AT_18,
    remeasure,
    velocityTooClose: latestAge >= VELOCITY_LAST_MONTH,
    heightAt18Missing: finiteOrNull(metrics.heightAt18) === null,
    bmiMissing: finiteOrNull(metrics.bmi) === null,
    bmiAt18Missing: finiteOrNull(metrics.bmiAt18) === null,
  };
}

/** The source's metrics (EvaluateAthlete's `bmi`, `bmi_at_18`, `height_at_18`) under the page's names. */
export function growthMetrics(metrics: Partial<Record<MetricName, number | null>> | null | undefined): GrowthMetrics {
  return {
    bmi: finiteOrNull(metrics?.bmi),
    bmiAt18: finiteOrNull(metrics?.bmi_at_18),
    heightAt18: finiteOrNull(metrics?.height_at_18),
  };
}
