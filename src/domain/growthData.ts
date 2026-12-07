// GrowthData (G3-C1): the one view-ready growth object per athlete. The contract G3-C2 (the height chart), G3-C3 (the
// page) and G6 (the guest teaser, with `sample` flags) share. Built by the pure buildGrowthData from what the
// current-athlete source holds; useGrowth() (src/features/growth) feeds it.
import { ageInMonths } from './age';
import type { AthleteView, Gender, HistoryRow, LatestValue, MetricName } from './athlete';
import { isoDate, localDate, type DateInput } from './dates';
import {
  basedOnDate, growthMetrics, growthState, growthVelocity, heightPoint, heightPoints, HEIGHT_MEASURE, latestNumber, sinceFirst,
  WEIGHT_MEASURE, type GrowthMetrics, type GrowthState, type HeightPoint, type SinceFirst,
} from './growth';
import { remeasureDue, type RemeasureDue } from './remeasure';

export type { GrowthKind, GrowthMetrics, GrowthState, HeightPoint, SinceFirst } from './growth';

export interface GrowthSubject {
  /** Null for a guest card without a name. */
  name: string | null;
  gender: Gender | null;
  birthYear: number;
  birthMonth: number;
}

export interface GrowthData {
  /** The id `openEntrySlip` takes for "Add today's height" (guest: the card's local id). */
  athleteId: string | null;
  subject: GrowthSubject;
  /** The parent's local today, YYYY-MM-DD (from the clock). */
  today: string;
  /** Age in whole months today (the log's Today row, "9 y 11 m"). */
  ageMonthsToday: number;
  /** Measured heights, one per day, oldest first. */
  heights: HeightPoint[];
  /** The weight BMI uses (a guest's undated value counts as today's). */
  latestWeight?: { kg: number; date: string };
  /** Null when the formulas gave no number. */
  metrics: GrowthMetrics;
  /** cm per year to 18, one decimal; null when it can't be worked out (see growthVelocity). */
  velocity: number | null;
  /** First height to latest; null under two heights. */
  since: SinceFirst | null;
  /** G1-C2's remeasureDue from the latest height; null for guests. */
  remeasure: RemeasureDue | null;
  state: GrowthState;
  /** The header date: the later of the latest height's and weight's dates; null with neither. */
  basedOn: string | null;
  /** G6: values shown as samples on the guest teaser (hatched, "Sample" tag). */
  sample?: { bmi?: boolean; bmiAt18?: boolean; velocity?: boolean; heightAt18?: boolean };
}

export type GrowthInput = {
  athleteId: string | null;
  athlete: Pick<AthleteView, 'name' | 'gender' | 'birthYear' | 'birthMonth'> | null;
  latest: Record<string, LatestValue>;
  metrics: Partial<Record<MetricName, number | null>> | null | undefined;
  /** Every saved row (signed-in); [] for a guest. */
  history: readonly HistoryRow[];
  /** The source's interval; null skips "measure again" (guests). Never a literal here. */
  remeasureAfterDays: number | null;
  today: DateInput;
};

/**
 * The growth object, or null when the athlete has no birth month and year (the shared link; a guest card before
 * its first page): ages, the chart and every estimate need them.
 * Heights come from the history; without any height row in it (a guest), the latest height is the one point.
 */
export function buildGrowthData(input: GrowthInput): GrowthData | null {
  const { athlete } = input;
  if (!athlete || athlete.birthYear === undefined || athlete.birthMonth === undefined) return null;
  const birth = { birthYear: athlete.birthYear, birthMonth: athlete.birthMonth };
  const today = isoDate(input.today);

  let heights = heightPoints(input.history, birth);
  if (!heights.length) {
    const one = latestNumber(input.latest, HEIGHT_MEASURE, today);
    if (one) heights = [heightPoint(one.date, one.value, one.source, birth)];
  }
  const latestHeight = heights.length ? heights[heights.length - 1] : null;
  const weight = latestNumber(input.latest, WEIGHT_MEASURE, today);
  const metrics = growthMetrics(input.metrics);
  const ageMonthsToday = ageInMonths(birth.birthYear, birth.birthMonth, localDate(today));
  // G1-C2's rule, from the newest height with a value: the same date B2's GetAthletes.latest.lastHeightOn gives the bell.
  const remeasure = input.remeasureAfterDays === null
    ? null
    : remeasureDue({ lastHeightOn: latestHeight?.date ?? null, remeasureAfterDays: input.remeasureAfterDays, today });

  return {
    athleteId: input.athleteId,
    subject: { name: athlete.name, gender: athlete.gender, ...birth },
    today,
    ageMonthsToday,
    heights,
    ...(weight ? { latestWeight: { kg: weight.value, date: weight.date } } : {}),
    metrics,
    velocity: growthVelocity(metrics.heightAt18, latestHeight?.cm, latestHeight?.ageMonths),
    since: sinceFirst(heights),
    remeasure,
    state: growthState({ heights, hasWeight: !!weight, metrics, ageMonthsToday, remeasure }),
    basedOn: basedOnDate(latestHeight, weight),
  };
}
