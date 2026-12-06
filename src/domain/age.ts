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
