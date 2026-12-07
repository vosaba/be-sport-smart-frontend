// The one typed factory for mocked current-athlete sources in tests (G2, G3 and later groups use it), so a change
// to the AthleteSource shape fails the build. Defaults: a signed-in, ready source for Mia (11, girl, red).
import {
  type AthleteResults, type AthleteSource, type AthleteView, DEFAULT_REMEASURE_AFTER_DAYS, EMPTY_METRICS,
  type LatestValue, type SaveOutcome,
} from '../domain/athlete';

export function makeAthleteView(overrides: Partial<AthleteView> = {}): AthleteView {
  return {
    id: 'mia-id', name: 'Mia', colour: 'red', age: 11, gender: 'Female', plays: [{ sport: 'volleyball', position: null }],
    birthYear: 2015, birthMonth: 8, ...overrides,
  };
}

export function makeAthleteResults(overrides: Partial<AthleteResults> = {}): AthleteResults {
  return { sports: [], metrics: { ...EMPTY_METRICS }, sharpness: 0, profileWarnings: [], rows: [], total: null, ...overrides };
}

export function makeLatest(values: Record<string, string>, extra: Partial<LatestValue> = {}): Record<string, LatestValue> {
  return Object.fromEntries(Object.entries(values).map(([measure, value]) => [measure, {
    measure, value, notation: null, measuredOn: '2026-09-12', source: measure === 'age' || measure === 'gender' ? 'Profile' : 'Home', ...extra,
  } satisfies LatestValue]));
}

export function makeAthleteSource(overrides: Partial<AthleteSource> = {}): AthleteSource {
  const kind = overrides.kind ?? 'signedIn';
  const latest = overrides.latest ?? makeLatest({ age: '11', gender: 'Female' });
  const results = overrides.results === undefined ? makeAthleteResults() : overrides.results;
  const outcome: SaveOutcome = { latest, results: results ?? makeAthleteResults() };
  return {
    kind,
    status: 'ready',
    athleteId: 'mia-id',
    remeasureAfterDays: DEFAULT_REMEASURE_AFTER_DAYS,
    athlete: makeAthleteView(kind === 'shared' ? { birthYear: undefined, birthMonth: undefined } : {}),
    latest,
    results,
    readOnly: kind === 'shared',
    save: () => Promise.resolve(outcome),
    refresh: () => Promise.resolve(),
    loadHistory: () => Promise.resolve([]),
    ...overrides,
  };
}
