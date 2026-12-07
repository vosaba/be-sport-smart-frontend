// The G3 fixture (G3-C1 "Tests first"): the design's numbers from p08 Growth C, never the dev seed. Every G3 unit
// test (C1 to C3) uses these and the fixed clock: 5 Dec 2026, 12:00 local (the design's "today").
import { makeAthleteResults, makeAthleteSource, makeAthleteView } from '../../../test/makeAthleteSource';
import type { AthleteSource, AthleteView, HistoryRow, LatestValue } from '../../athlete';

/** The design's today: 5 Dec 2026, 12:00 local. */
export const TODAY = new Date(2026, 11, 5, 12);
export const clockAt = (iso: string, hour = 12): Date => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, hour);
};

export const REMEASURE_AFTER_DAYS = 90;

let created = 0;
/** A history row; createdAt follows the measuredOn day unless given. */
export function row(measure: string, measuredOn: string, value: string | null, extra: Partial<HistoryRow> = {}): HistoryRow {
  created += 1;
  return {
    measure, value, notation: null, measuredOn, source: 'Home',
    createdAt: `${measuredOn}T10:00:${String(created % 60).padStart(2, '0')}Z`, ...extra,
  };
}

const latestRow = (measure: string, value: string, measuredOn: string | null, source: LatestValue['source'] = 'Home'): LatestValue =>
  ({ measure, value, notation: null, measuredOn, source });

// --------------------------------------------------------------------------------------------------- Ava

/** Ava: born January 2017, girl (9 y 11 m on 5 Dec 2026). */
export const AVA: AthleteView = makeAthleteView({ id: 'ava-id', name: 'Ava', colour: 'green', age: 9, gender: 'Female', birthYear: 2017, birthMonth: 1, plays: [{ sport: 'swimming', position: null }] });
export const AVA_BIRTH = { birthYear: 2017, birthMonth: 1 };

export const AVA_HISTORY: HistoryRow[] = [
  row('height', '2026-02-07', '131.9'),
  row('height', '2026-06-06', '133.8'),
  row('height', '2026-09-05', '135.2'),
  row('weight', '2026-09-05', '30.5'),
];

export const AVA_LATEST: Record<string, LatestValue> = {
  age: latestRow('age', '9.5', null, 'Profile'),
  gender: latestRow('gender', 'Female', null, 'Profile'),
  height: latestRow('height', '135.2', '2026-09-05'),
  weight: latestRow('weight', '30.5', '2026-09-05'),
};

export const AVA_METRICS = { bmi: 16.7, bmi_at_18: 20.6, height_at_18: 163 };

export function avaSource(overrides: Partial<AthleteSource> = {}): AthleteSource {
  return makeAthleteSource({
    athleteId: 'ava-id',
    athlete: AVA,
    latest: AVA_LATEST,
    results: makeAthleteResults({ metrics: { ...AVA_METRICS } }),
    remeasureAfterDays: REMEASURE_AFTER_DAYS,
    loadHistory: () => Promise.resolve(AVA_HISTORY),
    ...overrides,
  });
}

// --------------------------------------------------------------------------------------------------- Mia

/** Mia: born August 2015, girl; one height, 148 cm on 12 Sep 2026 (the design's date), weight 38 kg. */
export const MIA: AthleteView = makeAthleteView({ id: 'mia-id', name: 'Mia', colour: 'red', age: 11, gender: 'Female', birthYear: 2015, birthMonth: 8 });
export const MIA_BIRTH = { birthYear: 2015, birthMonth: 8 };

export const MIA_HISTORY: HistoryRow[] = [
  row('height', '2026-09-12', '148'),
  row('weight', '2026-09-12', '38'),
];

export const MIA_LATEST: Record<string, LatestValue> = {
  age: latestRow('age', '11', null, 'Profile'),
  gender: latestRow('gender', 'Female', null, 'Profile'),
  height: latestRow('height', '148', '2026-09-12'),
  weight: latestRow('weight', '38', '2026-09-12'),
};

export const MIA_METRICS = { bmi: 17.3, bmi_at_18: 20.6, height_at_18: 165.4 };

export function miaSource(overrides: Partial<AthleteSource> = {}): AthleteSource {
  return makeAthleteSource({
    athleteId: 'mia-id',
    athlete: MIA,
    latest: MIA_LATEST,
    results: makeAthleteResults({ metrics: { ...MIA_METRICS } }),
    remeasureAfterDays: REMEASURE_AFTER_DAYS,
    loadHistory: () => Promise.resolve(MIA_HISTORY),
    ...overrides,
  });
}
