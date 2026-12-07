// What the guest card means, worked out from the stored card, the measure list and today's date (G6-C3). Pure: no
// React, no network, no clock (callers pass `today`, the browser's local date). The guest source and the welcome sheet
// share it, so the sheet's age rule and the source's evaluation can't drift apart.
import type { Measure } from '../../api/core';
import {
  DEFAULT_AGE_OPTIONS, DEFAULT_AGE_RANGE, formulaAgeOn, halfYearAgeOn, ageOn, profileAllowedOn,
} from '../../domain/age';
import type { AthleteView, Gender, LatestValue } from '../../domain/athlete';
import { type GuestCard, GUEST_ATHLETE_ID } from '../../stores/GuestCardStore';
import { athleteColourNames } from '../../theme/vh/tokens';
import { MEASURE } from '../scorecard/events';

const measureOf = (measures: readonly Measure[], name: string) => measures.find((m) => m.name === name);

/** The age measure's options ("8", "8.5", … "18"), the list's own when loaded. */
export function ageOptions(measures: readonly Measure[]): readonly string[] {
  const options = measureOf(measures, MEASURE.age)?.options;
  return options && options.length > 0 ? options : DEFAULT_AGE_OPTIONS;
}

/** The age measure's MinValue..MaxValue (5 to 18 today): a card's birth date must be inside it, as for CreateAthlete. */
export function ageRange(measures: readonly Measure[]): { min: number; max: number } {
  const m = measureOf(measures, MEASURE.age);
  return { min: m?.minValue ?? DEFAULT_AGE_RANGE.min, max: m?.maxValue ?? DEFAULT_AGE_RANGE.max };
}

/** True when a birth month and year may start a card today (the half-year age is inside the age measure's range). */
export function birthAllowed(birthYear: number, birthMonth: number, today: Date, measures: readonly Measure[]): boolean {
  return profileAllowedOn(birthYear, birthMonth, today, ageRange(measures));
}

export const hasBirth = (card: Pick<GuestCard, 'birthYear' | 'birthMonth'>): card is { birthYear: number; birthMonth: number } & typeof card =>
  card.birthYear !== null && card.birthMonth !== null;

/** The gender as the app types it, or null when the card has none (or an unknown text). */
export function guestGender(card: Pick<GuestCard, 'gender'>): Gender | null {
  return card.gender === 'Male' || card.gender === 'Female' ? card.gender : null;
}

/**
 * The age the formulas get ("11", "11.5"), or null without a birth date or when the half-year age is not one of the
 * age measure's options: the card is then evaluated without age (B2's rule, the shared tests/fixtures/age-cases.json).
 */
export function guestFormulaAge(card: GuestCard, today: Date, measures: readonly Measure[]): string | null {
  return hasBirth(card) ? formulaAgeOn(card.birthYear, card.birthMonth, today, ageOptions(measures)) : null;
}

/** B2's "ageOutOfRange": a birth date whose age the formulas can't use. */
export const guestAgeOutOfRange = (card: GuestCard, today: Date, measures: readonly Measure[]): boolean =>
  hasBirth(card) && guestFormulaAge(card, today, measures) === null;

/** The stamped values the formulas get: home measures with a value (notations count as missing), plus age and gender. */
export function guestMeasureValues(card: GuestCard, today: Date, measures: readonly Measure[]): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [name, v] of Object.entries(card.values)) {
    const measure = measureOf(measures, name);
    if (!measure || measure.atFacility || name === MEASURE.age || name === MEASURE.gender) continue;
    if (v.value !== undefined && v.value.trim() !== '') values[name] = v.value;
  }
  const age = guestFormulaAge(card, today, measures);
  if (age !== null) values[MEASURE.age] = age;
  const gender = guestGender(card);
  if (gender !== null) values[MEASURE.gender] = gender;
  return values;
}

/**
 * The card's latest values as B2 gives them: stamped boxes with their date and notation, and age and gender from the
 * profile with `source: "Profile"` (shown as filled, never typed). The age reads as whole years, as the server's does.
 */
export function guestLatest(card: GuestCard, today: Date): Record<string, LatestValue> {
  const latest: Record<string, LatestValue> = {};
  for (const [name, v] of Object.entries(card.values)) {
    latest[name] = { measure: name, value: v.value ?? null, notation: v.notation ?? null, measuredOn: v.measuredOn, source: 'Home' };
  }
  if (hasBirth(card)) {
    latest[MEASURE.age] = {
      measure: MEASURE.age, value: String(ageOn(card.birthYear, card.birthMonth, today)), notation: null, measuredOn: null, source: 'Profile',
    };
  }
  const gender = guestGender(card);
  if (gender !== null) latest[MEASURE.gender] = { measure: MEASURE.gender, value: gender, notation: null, measuredOn: null, source: 'Profile' };
  return latest;
}

/**
 * Sharpness 0 to 100: the points of the measures that have a value, as the server adds them for an athlete. Age and
 * gender count once the profile has them (the server counts age too when it is out of the formulas' range).
 */
export function guestSharpness(card: GuestCard, measures: readonly Measure[]): number {
  const filled = new Set<string>();
  for (const [name, v] of Object.entries(card.values)) {
    const measure = measureOf(measures, name);
    if (measure && !measure.atFacility && v.value !== undefined && v.value.trim() !== '') filled.add(name);
  }
  if (hasBirth(card)) filled.add(MEASURE.age);
  if (guestGender(card) !== null) filled.add(MEASURE.gender);
  let sum = 0;
  for (const name of filled) sum += measureOf(measures, name)?.points ?? 0;
  return Math.min(100, sum);
}

/** What pages show about the card: "Mia", 11, a girl, the first palette colour, no plays; no name → "Your card". */
export function guestAthleteView(card: GuestCard, today: Date): AthleteView {
  const born = hasBirth(card);
  return {
    id: GUEST_ATHLETE_ID,
    name: card.name,
    colour: athleteColourNames[0],
    age: born ? ageOn(card.birthYear, card.birthMonth, today) : null,
    gender: guestGender(card),
    plays: [],
    ...(born ? { birthYear: card.birthYear, birthMonth: card.birthMonth } : {}),
  };
}

/** The age in half years (11.5), for tests and the sheet's hint. */
export const guestHalfYearAge = (card: GuestCard, today: Date): number | null =>
  (hasBirth(card) ? halfYearAgeOn(card.birthYear, card.birthMonth, today) : null);
