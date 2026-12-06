// The entry slip's words (G1-C5). Static i18n `scorecard.slip.*`, `scorecard.howTo.*`, `scorecard.saveError.*` and
// `scorecard.save.*`; the defaults below are the design's wording (scorecard C state 1, phone state 2), and the
// states the design didn't draw are marked "proposed" (README architect decision 13).
import type { AthleteView } from '../../domain/athlete';

import type { Translate } from './translate';

export const SLIP = {
  aria: 'Entry slip: {{name}}, {{measure}}',
  ariaNoName: 'Entry slip: {{measure}}',
  head: '{{name}} · {{measure}}',
  close: 'Close the slip',
  forDate: 'For {{date}}',
  valueIn: 'Value in {{unit}}',
  value: 'Value',
  decrease: 'Decrease',
  increase: 'Increase',
  yes: 'Yes',
  no: 'No',
  lastStamp: 'Last stamp: {{value}} on {{date}}.',
  lastStampNoDate: 'Last stamp: {{value}}.',
  // proposed: the last stamp was a notation
  lastNotSure: 'Last marked not sure on {{date}}.',
  lastDidntTest: 'Last marked didn’t test on {{date}}.',
  range: 'Between {{min}} and {{max}} {{unit}}.',
  outOfRange: 'That’s outside {{min}}–{{max}} {{unit}}. Check the unit?',
  // proposed: only one end of the range is known, or the text isn't a number, or nothing was chosen
  belowMin: 'That’s below {{min}} {{unit}}. Check the unit?',
  aboveMax: 'That’s above {{max}} {{unit}}. Check the unit?',
  notNumber: 'Type a number, like 148 or 135.5.',
  empty: 'Type a value first, or choose Not sure or Didn’t test.',
  notChosen: 'Choose one first, or choose Not sure or Didn’t test.',
  stampIt: 'Stamp it',
  notSure: 'Not sure',
  didntTest: 'Didn’t test',
  why: '+{{points}} sharpness.',
  mover: 'One of the three boxes that move the standings most.',
  savesItself: 'Stamps save to {{name}}’s card by themselves.',
  savesItselfNoName: 'Stamps save to the card by themselves.',
  saving: 'Saving…',
  // the design's "Watch the 40-second how-to": durations are unknown (G1-C5)
  watchVideo: 'Watch the how-to video',
  stepsAndVideo: 'Steps and video',
  // proposed: a measure without a video
  stepsOnly: 'How to measure',
  combineDay: 'Combine Day',
  facilityCoach: 'Measured by a coach',
} as const;

export const HOW_TO = {
  dialogTitle: 'How to measure: {{measure}}',
  close: 'Close',
  videoTitle: 'How to measure {{measure}}: video',
  videoUnavailable: 'The video can’t load right now. The steps above are all you need.',
  // proposed: alt text for a runtime picture without its own
  pictureAlt: 'How to measure {{measure}}',
} as const;

export const SAVE_ERROR = {
  generic: 'That value can’t be saved. Check it and try again.',
  failed: 'Couldn’t save. Try again.',
} as const;

/** Proposed texts for the server's SaveAthleteValues codes (01-base B2; `errorData` fills the blanks). */
export const SAVE_ERROR_CODES: Readonly<Record<string, string>> = {
  ValueInvalid: 'That value can’t be saved. Check it and try again.',
  ValueInvalidRange: 'That’s outside {{min}}–{{max}} {{unit}}. Check the unit?',
  FacilityMeasure: 'A coach measures this one at a Combine Day.',
  ReadonlyMeasure: 'This box can’t be changed here.',
  ProfileMeasure: 'This comes from the profile. Edit the profile instead.',
  MeasuredOnInvalid: 'That date can’t be used. Pick a day between {{earliest}} and {{latest}}.',
  UnknownMeasure: 'This box isn’t on the card any more. Reload the page.',
};

export const SAVE_BAR = {
  saving: 'Saving to {{name}}’s card…',
  savingNoName: 'Saving to the card…',
  saved: 'Saved to {{name}}’s card',
  savedNoName: 'Saved to the card',
  momentAgo: 'a moment ago',
  minuteAgo: '1 minute ago',
  minutesAgo: '{{n}} minutes ago',
  hourAgo: '1 hour ago',
  hoursAgo: '{{n}} hours ago',
  byThemselves: 'Stamps save by themselves.',
} as const;

export const slipText = (key: keyof typeof SLIP, t: Translate, options: Record<string, unknown> = {}) =>
  t(`scorecard.slip.${key}`, { defaultValue: SLIP[key], ...options });

export const howToText = (key: keyof typeof HOW_TO, t: Translate, options: Record<string, unknown> = {}) =>
  t(`scorecard.howTo.${key}`, { defaultValue: HOW_TO[key], ...options });

export const saveBarText = (key: keyof typeof SAVE_BAR, t: Translate, options: Record<string, unknown> = {}) =>
  t(`scorecard.save.${key}`, { defaultValue: SAVE_BAR[key], ...options });

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** "a moment ago" under a minute, then minutes, then hours. */
export function savedAgo(at: number, nowMs: number, t: Translate): string {
  const ms = Math.max(0, nowMs - at);
  if (ms < MINUTE) return saveBarText('momentAgo', t);
  if (ms < HOUR) {
    const n = Math.floor(ms / MINUTE);
    return n === 1 ? saveBarText('minuteAgo', t) : saveBarText('minutesAgo', t, { n });
  }
  const n = Math.floor(ms / HOUR);
  return n === 1 ? saveBarText('hourAgo', t) : saveBarText('hoursAgo', t, { n });
}

/** The slip's accessible name: "Entry slip: Mia, Height". */
export function slipName(athlete: AthleteView | null, label: string, t: Translate): string {
  return athlete?.name ? slipText('aria', t, { name: athlete.name, measure: label }) : slipText('ariaNoName', t, { measure: label });
}
