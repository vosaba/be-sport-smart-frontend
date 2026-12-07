// The live card preview's facts (G4-C4, design option B), worked out from the form's values as the parent types.
// Pure: the card component and the phone steps' mini card both draw from it.
import type { Measure } from '../../../api/core';
import type { PatchLetter, PatchState } from '../../../components/vh';
import { ageOn } from '../../../domain/age';
import type { Gender, Play } from '../../../domain/athlete';
import { PROFILE_MEASURES } from '../../../domain/measures';
import type { AthleteColour } from '../../../theme/vh/tokens';

import type { AthleteFormValues } from './athleteFormSchema';

export interface PreviewFacts {
  /** The trimmed name, or null while it is empty ("Your athlete", avatar "?"). */
  name: string | null;
  colour: AthleteColour;
  /** Whole years today, once the birth month and year are both picked. */
  age: number | null;
  gender: Gender | null;
  /** Birth month and year once both are picked. */
  born: { year: number; month: number } | null;
  /** Birth and gender set: Event S fills itself on save (the S patch is lit). */
  profileSet: boolean;
  plays: Play[];
}

export function previewFacts(values: Pick<AthleteFormValues, 'name' | 'birthMonth' | 'birthYear' | 'gender' | 'plays' | 'colour'>, today: Date): PreviewFacts {
  const name = values.name.trim();
  const born = values.birthMonth !== '' && values.birthYear !== '' ? { year: values.birthYear, month: values.birthMonth } : null;
  const gender = values.gender === '' ? null : values.gender;
  return {
    name: name || null,
    colour: values.colour,
    age: born ? ageOn(born.year, born.month, today) : null,
    gender,
    born,
    profileSet: born !== null && gender !== null,
    plays: values.plays,
  };
}

/** The patches a new athlete's card will show: S earned once birth and gender are set; the rest not started. */
export function addPatches(profileSet: boolean): Record<PatchLetter, PatchState> {
  return { S: profileSet ? 'earned' : 'notStarted', M: 'notStarted', A: 'notStarted', R: 'notStarted', T: 'notStarted' };
}

export interface ProfilePoints {
  /** B2 `points` of age + gender (what saving adds to sharpness); null while the measure list isn't in. */
  points: number | null;
  /** Points every home box together can reach (the ruler's Combine Day zone starts there); null while loading. */
  homeMax: number | null;
}

/** Age and gender's share of sharpness, from GetAvailableMeasures' `points` (never a hard-coded number). */
export function profilePoints(measures: readonly Measure[]): ProfilePoints {
  const profile = measures.filter((m) => (PROFILE_MEASURES as readonly string[]).includes(m.name));
  if (profile.length === 0 || profile.some((m) => m.points === null)) return { points: null, homeMax: null };
  const points = profile.reduce((sum, m) => sum + (m.points ?? 0), 0);
  const homeMax = measures.filter((m) => !m.atFacility).reduce((sum, m) => sum + (m.points ?? 0), 0);
  return { points, homeMax };
}
