// Measure labels, units and icons, keyed by the measure names B2 recorded from the local config (2026-12-05):
// age, gender, height, weight, wing_span, somatotype, jawline, blood_type, resting_hr, long_jump, shuttle_run,
// throw, kick. Labels are static i18n keys (`measures.<name>.label`, wording from the designs); a measure added
// later falls back to its name in words, a blank unit and the "unknown" icon until someone adds it here.
import type { VhIconName } from '../components/vh/VhIcon';

export const PROFILE_MEASURES = ['age', 'gender'] as const;

const UNITS: Record<string, string> = {
  age: 'yrs',
  height: 'cm',
  weight: 'kg',
  wing_span: 'cm',
  resting_hr: 'bpm',
  long_jump: 'cm',
  shuttle_run: 'sec',
  throw: 'm/s',
  kick: 'm/s',
};

const ICONS: Record<string, VhIconName> = {
  age: 'age',
  gender: 'gender',
  height: 'height',
  weight: 'weight',
  wing_span: 'wingspan',
  somatotype: 'body-type',
  jawline: 'face-type',
  blood_type: 'blood-type',
  resting_hr: 'heart-rate',
  long_jump: 'jump',
  shuttle_run: 'run',
  throw: 'throw',
  kick: 'kick',
};

/** The measures the designs draw, in the scorecard's order. */
export const KNOWN_MEASURES = Object.keys(ICONS);

/** "wing_span" → "Wing span". */
export function humanizeMeasureName(name: string): string {
  const words = name.replace(/[_-]+/g, ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : name;
}

/** Unit shown after a value ("148 cm"); '' for measures without one (gender, option lists). */
export function measureUnit(name: string): string {
  return UNITS[name] ?? '';
}

export function measureIcon(name: string): VhIconName {
  return ICONS[name] ?? 'unknown';
}

/** The static i18n key of a measure's label. */
export function measureLabelKey(name: string): string {
  return `measures.${name}.label`;
}

/** True for the measures that come from the profile (age, gender): never typed, never saved from a slip. */
export function isProfileMeasure(name: string): boolean {
  return (PROFILE_MEASURES as readonly string[]).includes(name);
}

type Translate = (key: string, options: { defaultValue: string }) => string;

/** Label from the static namespace, else the name in words. */
export function measureLabel(name: string, t: Translate): string {
  return t(measureLabelKey(name), { defaultValue: humanizeMeasureName(name) });
}
