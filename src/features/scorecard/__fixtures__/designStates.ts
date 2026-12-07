// Test fixtures copied from the design's sample states (redesign/03-varsity-heritage-individual-layouts/_src/d_card.py:
// M points, MIA_ST, LEO_ST, AVA_ST, dates in LAST). Made-up athletes; never the dev seed, never real data. "Today" in
// these tests is 5 Dec 2026 (fixed); the design's "12 Sep" and "20 Sep" are 2026.
import type { Measure } from '../../../api/core';
import type { AthleteResults, AthleteView, LatestValue, Notation, RankedSportRow, ValueSource } from '../../../domain/athlete';
import type { RankTier } from '../../../theme/vh/tokens';
import { MEASURE } from '../events';

export const TODAY = '2026-12-05';
export const SEP_12 = '2026-09-12';
export const SEP_20 = '2026-09-20';

const ageOptions = Array.from({ length: 21 }, (_, i) => String(8 + i / 2));

const measure = (name: string, points: number, over: Partial<Measure> = {}): Measure => ({
  name,
  type: 'Number',
  minValue: null,
  maxValue: null,
  availability: 'NoRestriction',
  measurableByUser: true,
  options: [],
  atFacility: false,
  points,
  ...over,
});

const option = (name: string, points: number, options: string[]) => measure(name, points, { type: 'String', options });
const facility = (name: string, points: number) =>
  measure(name, points, { availability: 'Facility', atFacility: true, measurableByUser: false });

/** The design's 13 measures and points (home boxes 65, timed events 35), in the order the server might send them. */
export const DESIGN_MEASURES: Measure[] = [
  measure(MEASURE.age, 10, { options: ageOptions, minValue: 5, maxValue: 18 }),
  facility(MEASURE.shuttleRun, 13),
  option(MEASURE.bloodType, 2, ['O', 'A', 'B', 'AB']),
  option(MEASURE.gender, 6, ['Male', 'Female']),
  measure(MEASURE.height, 10, { minValue: 80, maxValue: 230 }),
  option(MEASURE.faceType, 2, ['U-shape', 'V-shape', 'Square']),
  facility(MEASURE.kick, 11),
  measure(MEASURE.longJump, 10),
  measure(MEASURE.restingPulse, 5),
  option(MEASURE.bodyType, 6, ['Ectomorph', 'Mesomorph', 'Endomorph']),
  facility(MEASURE.throw, 11),
  measure(MEASURE.weight, 6),
  measure(MEASURE.wingSpan, 8),
];

type V = string | 'NS' | 'DNT';

/** Builds latest values the way B2 sends them: Profile age and gender, Home values with their dates. */
export function latestOf(
  profile: { age: string; gender: 'Male' | 'Female' },
  home: Record<string, V>,
  dates: Record<string, string> = {},
  source: ValueSource = 'Home',
): Record<string, LatestValue> {
  const out: Record<string, LatestValue> = {
    [MEASURE.age]: { measure: MEASURE.age, value: profile.age, notation: null, measuredOn: null, source: 'Profile' },
    [MEASURE.gender]: { measure: MEASURE.gender, value: profile.gender, notation: null, measuredOn: null, source: 'Profile' },
  };
  for (const [name, v] of Object.entries(home)) {
    const notation: Notation | null = v === 'NS' ? 'NotSure' : v === 'DNT' ? 'DidntTest' : null;
    out[name] = { measure: name, value: notation ? null : v, notation, measuredOn: dates[name] ?? SEP_12, source };
  }
  return out;
}

export function coachValues(values: Record<string, string>, measuredOn: string): Record<string, LatestValue> {
  return Object.fromEntries(Object.entries(values).map(([name, value]) => [name, { measure: name, value, notation: null, measuredOn, source: 'Coach' as const }]));
}

const LAST_DATES = {
  [MEASURE.height]: SEP_12, [MEASURE.weight]: SEP_12, [MEASURE.wingSpan]: SEP_12, [MEASURE.bodyType]: SEP_12,
  [MEASURE.faceType]: SEP_12, [MEASURE.bloodType]: SEP_12, [MEASURE.restingPulse]: SEP_20, [MEASURE.longJump]: SEP_20,
};

// MIA_ST: the T boxes are drawn "REQ" in the design; without G5 they are empty (phase none).
export const MIA_LATEST = latestOf({ age: '11', gender: 'Female' }, {
  [MEASURE.height]: '148', [MEASURE.weight]: '38', [MEASURE.wingSpan]: '151',
  [MEASURE.bodyType]: 'Mesomorph', [MEASURE.faceType]: 'NS', [MEASURE.bloodType]: 'NS',
  [MEASURE.restingPulse]: '78', [MEASURE.longJump]: '162',
}, LAST_DATES);

export const LEO_LATEST = latestOf({ age: '14.5', gender: 'Male' }, {
  [MEASURE.height]: '172', [MEASURE.weight]: '58', [MEASURE.wingSpan]: '176',
  [MEASURE.bodyType]: 'Ectomorph', [MEASURE.faceType]: 'U-shape', [MEASURE.bloodType]: 'NS',
  [MEASURE.restingPulse]: 'NS', [MEASURE.longJump]: '205',
}, LAST_DATES);

export const AVA_LATEST = latestOf({ age: '9.5', gender: 'Female' }, {
  [MEASURE.height]: '135.2', [MEASURE.weight]: '30.5', [MEASURE.wingSpan]: 'NS',
}, LAST_DATES);

export const MIA: AthleteView = {
  id: 'mia-id', name: 'Mia', colour: 'red', age: 11, gender: 'Female', plays: [{ sport: 'volleyball', position: null }], birthYear: 2015, birthMonth: 8,
};
export const LEO: AthleteView = {
  id: 'leo-id', name: 'Leo', colour: 'blue', age: 14, gender: 'Male', plays: [{ sport: 'volleyball', position: 'volleyball_setter' }], birthYear: 2012, birthMonth: 3,
};
export const AVA: AthleteView = {
  id: 'ava-id', name: 'Ava', colour: 'green', age: 9, gender: 'Female', plays: [{ sport: 'swimming', position: null }], birthYear: 2017, birthMonth: 1,
};
/** Noah, 6 (born March 2020): under the first age option, so B2 sends profileWarnings ageOutOfRange. */
export const NOAH: AthleteView = {
  id: 'noah-id', name: 'Noah', colour: 'teal', age: 6, gender: 'Male', plays: [], birthYear: 2020, birthMonth: 3,
};
export const NOAH_LATEST = latestOf({ age: '6', gender: 'Male' }, {});

const TIERS: RankTier[] = ['top1', 'top2', 'top3', 'top4', 'top5', 'top6', 'top7'];

/** A ranked row as B4 gives it (score: lower is a closer match). */
export const row = (key: string, rank: number | null, score: number | null = rank, slug = key.replace(/_/g, '-')): RankedSportRow => ({
  key, slug, score, rank, tier: rank === null ? 'unknown' : TIERS[Math.min(rank, 7) - 1], played: false, positions: [],
});

export const results = (over: Partial<AthleteResults> = {}): AthleteResults => ({
  sports: [],
  metrics: { bmi: null, bmi_at_18: null, height_at_18: null },
  sharpness: 61,
  profileWarnings: [],
  rows: [],
  total: 33,
  ...over,
});
