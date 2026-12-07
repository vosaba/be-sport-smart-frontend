// The Growth page's words (G3-C3): `growth.page.*` in the static namespace, with the same English defaults here so
// tests and a missing key still read right. Copy marked "proposed" in G3-growth.md (no height, no weight, adult, the
// measure-again line, a height today) is the architect's to check.
import { useCallback } from 'react';

import type { Pronouns } from '../../domain/pronouns';
import type { Translate } from '../../domain/translate';
import { useStaticTranslation } from '../../hooks/UseTranslation';

export const GROWTH_TEXT = {
  // header
  title: '{{name}}’s growth',
  titleNoName: 'Your athlete’s growth',
  subBoth: 'From {{possessive}} latest height and weight · {{date}}',
  subHeight: 'From {{possessive}} latest height · {{date}}',
  subWeight: 'From {{possessive}} latest weight · {{date}}',
  subNone: 'No height or weight yet.',
  oneHeightSoFar: 'one height so far',
  addHeight: 'Add today’s height',
  // the numbers
  heightAt18: 'Projected height at 18',
  estimate: 'Estimate',
  sample: 'Sample',
  sampleNote: 'Create a free account to see your athlete’s own.',
  about: 'about',
  cm: 'cm',
  velocity: 'Growth velocity',
  velocityShort: 'Velocity',
  cmPerYear: 'cm/year',
  cmPerYearShort: 'cm/yr',
  velocityNote: 'average gain to 18',
  since: 'Since {{date}}',
  needsSecond: 'needs a second height',
  notYet: 'not available yet',
  needsHeight: 'needs height',
  needsWeight: 'needs weight',
  needsBoth: 'needs height and weight',
  adult: 'Projections stop at 18.',
  // the chart without a height
  emptyChart: 'Add {{name}}’s height to see the estimate at 18.',
  emptyChartNoName: 'Add a height to see the estimate at 18.',
  // the heights log
  logTitle: 'Heights so far',
  logCount: '{{count}} on the card',
  caption: '{{name}}’s heights',
  captionNoName: 'Heights so far',
  colDate: 'Date',
  colAge: 'Age',
  colHeight: 'Height',
  colSince: 'Since the last one',
  today: 'Today, {{date}}',
  heightCm: '{{cm}} cm',
  changeToday: 'Change',
  changeTodayLabel: 'Change today’s height',
  remeasureOn: 'Measure again on {{date}}.',
  remeasureDue: 'Time to measure again.',
  phoneRow: '{{date}} · {{change}}',
  coach: 'Measured by a coach',
  weightFoot: 'Weight for BMI: {{kg}} kg on {{date}}. Heights and weight are also boxes on the scorecard.',
  noWeightFoot: 'No weight yet. Weight is a box on the scorecard.',
  // BMI
  bmiTitle: 'BMI',
  bmiToday: 'Today',
  bmiAt18: 'At 18',
  bmiFrom: '{{kg}} kg at {{cm}} cm',
  bmiUsualPath: 'on the usual path',
  bmiFoot: 'kg/m². A number for the formulas, not a grade.',
  addWeight: 'Add weight',
  // what it means
  meaningTitle: 'What it means',
  meaningLead: 'A number for the formulas, not a grade.',
  meaningBody: 'The standings use these to match sports to {{name}}’s build as {{subject}} grows. There is no good or bad value here.',
  meaningBodyThey: 'The standings use these to match sports to {{name}}’s build as they grow. There is no good or bad value here.',
  meaningBodyShort: 'The standings use these to match sports to {{name}}’s build as {{subject}} grows. Projected values are estimates.',
  meaningBodyShortThey: 'The standings use these to match sports to {{name}}’s build as they grow. Projected values are estimates.',
  meaningNoName: 'your athlete',
  meaningBmiLead: 'BMI',
  meaningBmi: 'is weight for height. In children it changes a lot with age.',
  meaningProjectedLead: 'Projected',
  meaningProjected: 'values are estimates. They move a little with every new height.',
  meaningDoctor: 'A question about {{possessive}} growth is a question for {{possessive}} doctor, not for this page.',
  // states
  loading: 'Loading the growth page',
  loadFailed: 'Couldn’t load the growth numbers.',
  retry: 'Retry',
  dismiss: 'Dismiss',
} as const;

export type GrowthTextKey = keyof typeof GROWTH_TEXT;
export type GrowthText = (key: GrowthTextKey, options?: Record<string, unknown>) => string;

/** The page's text function, from a plain Translate (tests pass `defaultsOnly`). */
export const growthText = (t: Translate): GrowthText => (key, options) => t(`growth.page.${key}`, { defaultValue: GROWTH_TEXT[key], ...options });

export function useGrowthText(): { text: GrowthText; t: Translate } {
  const { t: ts } = useStaticTranslation();
  const t: Translate = useCallback((key, options) => ts(key, options ?? {}) as string, [ts]);
  return { text: useCallback<GrowthText>((key, options) => growthText(t)(key, options), [t]), t };
}

/** "she grows" / "they grow": the "they" form has its own key so the verb agrees. */
export const isThey = (p: Pronouns): boolean => p.subject === 'they';

/** One decimal, as the boxes show BMI and velocity ("16.7", "3.3"). */
export const oneDp = (n: number): string => (Math.round(n * 10) / 10).toFixed(1);

export const DASH = '—';
