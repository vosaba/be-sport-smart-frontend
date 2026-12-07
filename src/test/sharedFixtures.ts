// The shared link's answer (GetSharedAthlete) for tests: Leo of the design (p11 B), made up, never the dev seed.
import type { Measure } from '../api/core';
import type { AvailableMeasureDto, SharedAthleteResponse, SharedValueDto } from '../api/types';
import { DESIGN_MEASURES, LEO_LATEST } from '../features/scorecard/__fixtures__/designStates';
import { MEASURE } from '../features/scorecard/events';
import { LEO_SCORES } from '../features/standings/__tests__/fixtures';

import { ENTRY_NAMES } from './catalogueFixture';

const toDto = (m: Measure): AvailableMeasureDto => ({
  name: m.name, type: m.type, minValue: m.minValue, maxValue: m.maxValue, availability: m.availability,
  measurableByUser: m.measurableByUser, options: m.options, atFacility: m.atFacility, points: m.points ?? 0,
});

/** Leo's latest values as the link sends them: weight private, the rest as the parent's. */
export function sharedValues(hidden: string[] = [MEASURE.weight]): SharedValueDto[] {
  return Object.values(LEO_LATEST).map((v): SharedValueDto => (hidden.includes(v.measure) && v.source !== 'Profile'
    ? { measure: v.measure, hidden: true }
    : {
      measure: v.measure,
      ...(v.value !== null ? { value: v.value } : {}),
      ...(v.notation !== null ? { notation: v.notation } : {}),
      source: v.source,
      ...(v.measuredOn ? { measuredOn: v.measuredOn } : {}),
    }));
}

export function sharedResponse(over: Partial<SharedAthleteResponse> & { scores?: Record<string, number | null> } = {}): SharedAthleteResponse {
  const { scores = LEO_SCORES, ...rest } = over;
  return {
    athlete: { name: 'Leo', age: 14, gender: 'Male', colour: 'blue', plays: [{ sport: 'volleyball', position: 'volleyball_setter' }] },
    measures: DESIGN_MEASURES.map(toDto),
    values: sharedValues(),
    sports: ENTRY_NAMES.map((name) => ({ name, result: scores[name] ?? null })) as SharedAthleteResponse['sports'],
    sharpness: 58,
    profileWarnings: [],
    ...rest,
  };
}
