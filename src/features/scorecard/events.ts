// The five events of the scorecard (S M A R T) and which measure goes in which (G1-C2). This file only assigns
// measures to events; labels, units and icons come from B3b's measure helpers (src/domain/measures.ts).
import type { Measure } from '../../api/core';
import type { PatchLetter } from '../../components/vh/LetterPatch';
import { PROFILE_MEASURES } from '../../domain/measures';

import type { Translate } from './translate';

export type EventLetter = PatchLetter;

export const EVENT_LETTERS: readonly EventLetter[] = ['S', 'M', 'A', 'R', 'T'];

/**
 * The measure names B2 recorded from the local config (01-base B2, 2026-12-05). Code and tests refer to measures
 * through this one constant.
 */
export const MEASURE = {
  age: 'age',
  gender: 'gender',
  height: 'height',
  weight: 'weight',
  wingSpan: 'wing_span',
  bodyType: 'somatotype',
  faceType: 'jawline',
  bloodType: 'blood_type',
  restingPulse: 'resting_hr',
  longJump: 'long_jump',
  shuttleRun: 'shuttle_run',
  throw: 'throw',
  kick: 'kick',
} as const;

/**
 * The box map, in box order. T takes every measure with `atFacility` (whatever its name; the three listed come first);
 * R also takes any home measure not mapped here (after its own two, in the server's order).
 */
export const EVENT_MEASURES: Readonly<Record<EventLetter, readonly string[]>> = {
  S: PROFILE_MEASURES,
  M: [MEASURE.height, MEASURE.weight, MEASURE.wingSpan],
  A: [MEASURE.bodyType, MEASURE.faceType, MEASURE.bloodType],
  R: [MEASURE.restingPulse, MEASURE.longJump],
  T: [MEASURE.shuttleRun, MEASURE.throw, MEASURE.kick],
};

const HOME_EVENTS: readonly EventLetter[] = ['S', 'M', 'A', 'R'];

/** The event a measure belongs to. */
export function eventOf(measure: Pick<Measure, 'name' | 'atFacility'>): EventLetter {
  if (measure.atFacility) return 'T';
  return HOME_EVENTS.find((letter) => EVENT_MEASURES[letter].includes(measure.name)) ?? 'R';
}

/** The measures grouped by event, each event in box order (mapped names first, then the rest in the given order). */
export function groupByEvent<M extends Pick<Measure, 'name' | 'atFacility'>>(measures: readonly M[]): Record<EventLetter, M[]> {
  const groups: Record<EventLetter, M[]> = { S: [], M: [], A: [], R: [], T: [] };
  for (const measure of measures) groups[eventOf(measure)].push(measure);
  for (const letter of EVENT_LETTERS) {
    const order = EVENT_MEASURES[letter];
    const rank = (name: string) => {
      const i = order.indexOf(name);
      return i === -1 ? order.length : i;
    };
    // Array.prototype.sort is stable: unmapped measures keep the server's order.
    groups[letter].sort((a, b) => rank(a.name) - rank(b.name));
  }
  return groups;
}

/** The static i18n key of an event's name ("Sign-in", "Measure", "About me", "Ready, set", "Timed events"). */
export function eventNameKey(letter: EventLetter): string {
  return `scorecard.events.${letter}`;
}

const EVENT_NAMES: Record<EventLetter, string> = { S: 'Sign-in', M: 'Measure', A: 'About me', R: 'Ready, set', T: 'Timed events' };

export function eventName(letter: EventLetter, t: Translate): string {
  return t(eventNameKey(letter), { defaultValue: EVENT_NAMES[letter] });
}
