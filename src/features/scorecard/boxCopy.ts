// A box's words (G1-C4): its aria-label by state and its text, for the desktop box and the phone line alike.
// Static i18n `scorecard.box.*`; the Combine Day words come from combineDayCopy.ts.
import { combineDayBoxAria } from './combineDayCopy';
import { boxValueText } from './copy';
import { MEASURE } from './events';
import type { ScoreBox } from './model';
import type { Translate } from './translate';

const ARIA = {
  profile: '{{measure}}, {{value}}, from {{name}}’s profile',
  profileNoName: '{{measure}}, {{value}}, from the profile',
  empty: '{{measure}}, empty',
  filled: '{{measure}}, {{value}}, stamped',
  readOnly: '{{measure}}, {{value}}, locked',
  readOnlyEmpty: '{{measure}}, locked',
  notSure: '{{measure}}, marked not sure',
  didntTest: '{{measure}}, marked didn’t test',
  coach: '{{measure}}, {{value}}, measured by a coach',
  private: '{{measure}}, private',
  notUsedForRanking: 'not used for ranking',
  pending: 'not saved yet',
} as const;

const TEXT = {
  tapToFill: 'Tap to fill',
  points: '+{{points}}',
  notSure: 'not sure',
  didntTest: 'didn’t test',
  coach: 'COACH',
  // proposed (G6-C6): the shared link's "Private" box; the design draws it (p11 B, weight)
  private: 'Private',
  // proposed (G1-C6): a stamp kept on this device until it saves; the design draws no queued box
  pending: 'Not saved yet',
} as const;

const aria = (key: keyof typeof ARIA, t: Translate, options: Record<string, unknown> = {}) =>
  t(`scorecard.box.aria.${key}`, { defaultValue: ARIA[key], ...options });

export const boxText = (key: keyof typeof TEXT, t: Translate, options: Record<string, unknown> = {}) =>
  t(`scorecard.box.${key}`, { defaultValue: TEXT[key], ...options });

/** "+10"; null when the box carries no points ("+{points}" hides at 0). */
export function boxPoints(box: Pick<ScoreBox, 'points'>, t: Translate): string | null {
  return box.points > 0 ? boxText('points', t, { points: box.points }) : null;
}

/** The value as the aria-label says it: the age in whole years without the unit ("Age, 11, …"), else with it. */
function spokenValue(box: ScoreBox, t: Translate): string {
  if (box.measure === MEASURE.age && box.display?.kind === 'number') return box.display.text;
  return boxValueText(box, t) ?? '';
}

/**
 * The box's aria-label: "Age, 11, from Mia’s profile", "Height, empty", "Height, 148 cm, stamped", "Face type,
 * marked not sure", "Shuttle run, measured at a facility", "Shuttle run, Combine Day requested on 5 December",
 * "Shuttle run, 11.8 sec, measured by a coach". `label` is the measure's label; `name` the athlete's (null for a
 * guest card without one).
 */
export function boxAria(box: ScoreBox, label: string, name: string | null, t: Translate): string {
  const measure = label;
  let text: string;
  switch (box.state) {
    case 'profile':
      text = name ? aria('profile', t, { measure, name, value: spokenValue(box, t) }) : aria('profileNoName', t, { measure, value: spokenValue(box, t) });
      if (box.notUsedForRanking) text += `, ${aria('notUsedForRanking', t)}`;
      break;
    case 'empty':
      text = box.readOnly ? aria('readOnlyEmpty', t, { measure }) : aria('empty', t, { measure });
      break;
    case 'filled':
      text = aria(box.readOnly ? 'readOnly' : 'filled', t, { measure, value: spokenValue(box, t) });
      break;
    case 'notSure':
      text = aria('notSure', t, { measure });
      break;
    case 'didntTest':
      text = aria('didntTest', t, { measure });
      break;
    case 'coach':
      text = aria('coach', t, { measure, value: spokenValue(box, t) });
      break;
    case 'private':
      text = aria('private', t, { measure });
      break;
    case 'atFacility':
      text = combineDayBoxAria({ phase: 'none', date: null }, measure, t);
      break;
    case 'requested':
      text = combineDayBoxAria(box.combineDay ?? { phase: 'requested', date: null }, measure, t);
      break;
  }
  return box.pending ? `${text}, ${aria('pending', t)}` : text;
}

/** A box opens a slip (C5): stampable boxes the entry slip, facility boxes the facility slip. Profile and locked boxes never. */
export function opensSlip(box: Pick<ScoreBox, 'stampable' | 'atFacility'>): boolean {
  return box.stampable || box.atFacility;
}
