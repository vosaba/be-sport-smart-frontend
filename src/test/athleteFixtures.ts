// Made-up athletes for unit tests (the designs' Parker family), in the hand-written B2 wire format. Never the dev
// seed, never real data. Dates are fixed; tests that need "today" set the clock (src/domain/clock.ts).
import type {
  ApiAthleteWithLatest, ApiLatestValue, EvaluateAthleteResponse, GetAthletesResponse, GetAthleteValuesResponse,
} from '../api/athletes.types';

const latest = { valuesCount: 0, sharpness: 0, lastHeightOn: null, openCombineDayRequestOn: null };

export const leo: ApiAthleteWithLatest = {
  id: 'leo-id', name: 'Leo', birthYear: 2012, birthMonth: 3, gender: 'Male', colour: 'blue',
  plays: [{ sport: 'volleyball', position: 'volleyball_setter' }], consentGivenAt: '2026-01-10T10:00:00Z',
  createdAt: '2026-01-10T10:00:00Z', updatedAt: null, latest: { ...latest, valuesCount: 8, sharpness: 52, lastHeightOn: '2026-09-12' },
};

export const mia: ApiAthleteWithLatest = {
  id: 'mia-id', name: 'Mia', birthYear: 2015, birthMonth: 8, gender: 'Female', colour: 'red',
  plays: [{ sport: 'volleyball' }], consentGivenAt: '2026-01-10T10:05:00Z',
  createdAt: '2026-01-10T10:05:00Z', updatedAt: null, latest: { ...latest, valuesCount: 10, sharpness: 61, lastHeightOn: '2026-09-12' },
};

export const ava: ApiAthleteWithLatest = {
  id: 'ava-id', name: 'Ava', birthYear: 2017, birthMonth: 1, gender: 'Female', colour: 'green',
  plays: [{ sport: 'swimming' }], consentGivenAt: '2026-02-01T09:00:00Z',
  createdAt: '2026-02-01T09:00:00Z', updatedAt: null, latest: { ...latest, valuesCount: 4, sharpness: 30, lastHeightOn: '2026-09-05' },
};

/** GetAthletes, deliberately not in family order. */
export const athletesResponse = (athletes: ApiAthleteWithLatest[] = [ava, leo, mia], remeasureAfterDays = 90): GetAthletesResponse =>
  ({ remeasureAfterDays, athletes });

export const valuesResponse = (athleteId: string, extra: ApiLatestValue[] = []): GetAthleteValuesResponse => ({
  latest: [
    { measure: 'age', value: athleteId === 'leo-id' ? '14.5' : '11', notation: null, measuredOn: null, source: 'Profile' },
    { measure: 'gender', value: athleteId === 'leo-id' ? 'Male' : 'Female', notation: null, measuredOn: null, source: 'Profile' },
    { measure: 'height', value: athleteId === 'leo-id' ? '172' : '148', notation: null, measuredOn: '2026-09-12', source: 'Home' },
    ...extra,
  ],
});

export const evaluationResponse = (athleteId: string, sharpness = 61): EvaluateAthleteResponse => ({
  sports: [
    { name: 'volleyball', result: athleteId === 'leo-id' ? 2.1 : 1.71 },
    { name: 'basketball', result: athleteId === 'leo-id' ? 1.52 : 3.9 },
    { name: 'rowing', result: 'NaN' },
  ],
  metrics: [{ name: 'bmi', result: 17.3 }, { name: 'bmi_at_18', result: 20.6 }, { name: 'height_at_18', result: 165 }],
  sharpness,
  profileWarnings: [],
});
