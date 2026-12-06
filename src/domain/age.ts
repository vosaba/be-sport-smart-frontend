// Age from a birth month and year (01-base B2 "Profile to measures"). The caller passes today's date (the browser's
// local date); nothing here reads the clock. Only the month is known, so the birthday counts from the first day of
// the birth month. The shared fixture tests/fixtures/age-cases.json (from B2) is checked against these in phase 2.

/** Whole months from the birth month to today's month. */
export function ageInMonths(birthYear: number, birthMonth: number, today: Date): number {
  return (today.getFullYear() - birthYear) * 12 + (today.getMonth() + 1 - birthMonth);
}

/** Whole years, as pages show it ("11 yrs"). */
export function ageOn(birthYear: number, birthMonth: number, today: Date): number {
  return Math.floor(ageInMonths(birthYear, birthMonth, today) / 12);
}

/** The age sent to the formulas: floored to the half year (11 years 7 months → 11.5). */
export function halfYearAgeOn(birthYear: number, birthMonth: number, today: Date): number {
  return Math.floor(ageInMonths(birthYear, birthMonth, today) / 6) / 2;
}

/** The age measure's options (01-base B2, recorded 2026-12-05): 8, 8.5, … 18. Pass the measure's own list when loaded. */
export const DEFAULT_AGE_OPTIONS: readonly string[] = Array.from({ length: 21 }, (_, i) => String(8 + i / 2));

/** The age measure's range for a profile (MinValue 5, MaxValue 18). */
export const DEFAULT_AGE_RANGE = { min: 5, max: 18 } as const;

/**
 * The age sent to the formulas, as the age measure's option text ("14.5", "11"), or null when the half-year age is
 * not one of the options (under 8, past 18): the athlete is then evaluated without age (profileWarnings
 * "ageOutOfRange", as B2 does).
 */
export function formulaAgeOn(birthYear: number, birthMonth: number, today: Date, options: readonly string[] = DEFAULT_AGE_OPTIONS): string | null {
  const text = String(halfYearAgeOn(birthYear, birthMonth, today));
  return options.includes(text) ? text : null;
}

/** True when the age is outside the options, so the formulas get no age (B2's "ageOutOfRange"). */
export function isAgeOutOfRange(birthYear: number, birthMonth: number, today: Date, options: readonly string[] = DEFAULT_AGE_OPTIONS): boolean {
  return formulaAgeOn(birthYear, birthMonth, today, options) === null;
}

/** Whether a profile may have this birth date: the half-year age within the age measure's MinValue..MaxValue. */
export function profileAllowedOn(birthYear: number, birthMonth: number, today: Date, range: { min: number; max: number } = DEFAULT_AGE_RANGE): boolean {
  const age = halfYearAgeOn(birthYear, birthMonth, today);
  return age >= range.min && age <= range.max;
}
