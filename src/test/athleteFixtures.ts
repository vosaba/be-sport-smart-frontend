// Made-up athletes for unit tests (the designs' Parker family), in B2's wire format (generated types). Never the
// dev seed, never real data. Dates are fixed; tests that need "today" set the clock (src/domain/clock.ts).
import type {
  AthleteDto, AthleteLatestSummaryDto, AthleteSummaryDto, AthleteValuesResponse, EvaluateAthleteResponse,
  GetAthletesResponse, LatestValueDto,
} from '../api/types';

const summary = (a: AthleteDto, latest: Partial<AthleteLatestSummaryDto>): AthleteSummaryDto => ({
  athlete: a,
  latest: { valuesCount: 0, notationsCount: 0, sharpness: 0, lastHeightOn: null, openCombineDayRequestOn: null, ...latest },
});

const dto = (a: Omit<AthleteDto, 'consentVersion' | 'consentGivenAt' | 'updatedAt'>): AthleteDto =>
  ({ ...a, consentGivenAt: a.createdAt, consentVersion: 'placeholder', updatedAt: a.createdAt });

export const leo = summary(dto({
  id: 'leo-id', name: 'Leo', birthYear: 2012, birthMonth: 3, gender: 'Male', colour: 'blue',
  plays: [{ sport: 'volleyball', position: 'volleyball_setter' }], createdAt: '2026-01-10T10:00:00Z',
}), { valuesCount: 8, notationsCount: 2, sharpness: 52, lastHeightOn: '2026-09-12' });

export const mia = summary(dto({
  id: 'mia-id', name: 'Mia', birthYear: 2015, birthMonth: 8, gender: 'Female', colour: 'red',
  plays: [{ sport: 'volleyball', position: null }], createdAt: '2026-01-10T10:05:00Z',
}), { valuesCount: 10, notationsCount: 2, sharpness: 61, lastHeightOn: '2026-09-12' });

export const ava = summary(dto({
  id: 'ava-id', name: 'Ava', birthYear: 2017, birthMonth: 1, gender: 'Female', colour: 'green',
  plays: [{ sport: 'swimming', position: null }], createdAt: '2026-02-01T09:00:00Z',
}), { valuesCount: 4, notationsCount: 1, sharpness: 30, lastHeightOn: '2026-09-05' });

/** GetAthletes, deliberately not in family order. */
export const athletesResponse = (athletes: AthleteSummaryDto[] = [ava, leo, mia], remeasureAfterDays = 90): GetAthletesResponse =>
  ({ remeasureAfterDays, athletes });

/** An AthleteDto as create and update answer it. */
export const athleteDto = (a: AthleteSummaryDto, overrides: Partial<AthleteDto> = {}): AthleteDto => ({ ...(a.athlete as AthleteDto), ...overrides });

export const valuesResponse = (athleteId: string, extra: LatestValueDto[] = []): AthleteValuesResponse => ({
  athleteId,
  latest: [
    { measure: 'age', value: athleteId === 'leo-id' ? '14.5' : '11', notation: null, measuredOn: null, source: 'Profile' },
    { measure: 'gender', value: athleteId === 'leo-id' ? 'Male' : 'Female', notation: null, measuredOn: null, source: 'Profile' },
    { measure: 'height', value: athleteId === 'leo-id' ? '172' : '148', notation: null, measuredOn: '2026-09-12', source: 'Home' },
    ...extra,
  ],
  history: null,
});

export const evaluationResponse = (athleteId: string, sharpness = 61): EvaluateAthleteResponse => ({
  athleteId,
  sports: [
    { name: 'volleyball', result: athleteId === 'leo-id' ? 2.1 : 1.71 },
    { name: 'basketball', result: athleteId === 'leo-id' ? 1.52 : 3.9 },
    { name: 'rowing', result: 'NaN' },
  ],
  metrics: [{ name: 'bmi', result: 17.3 }, { name: 'bmi_at_18', result: 20.6 }, { name: 'height_at_18', result: 165 }],
  sharpness,
  profileWarnings: [],
});
