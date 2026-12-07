// The sport detail's words (G2-C4), static i18n `sportDetail.*` (the verdict's are `sportDetail.verdict.*`, in
// src/domain/sportVerdict.ts). Pure: pages pass the static namespace's `t` (wrapped as a Translate); without it the
// English defaults below are used (the same words as public/locales/en; a test keeps the two the same). Copy from
// p06 A and p05 A's panel; lines the designs didn't draw are marked "proposed" (README architect decision 13).
import { shortDate, weekdayShortDate } from '../../domain/dates';
import { defaultsOnly, type Translate } from '../../domain/translate';

const TEXT = {
  // The panel's name (p06 A: "Volleyball for Leo").
  regionLabel: '{{sport}} for {{name}}',
  regionLabelNoName: '{{sport}}',
  close: 'Close',
  back: 'Standings',
  loading: 'Loading {{sport}}…',
  // Header.
  rank: 'No. {{rank}} of {{total}} for {{name}}',
  rankNoName: 'No. {{rank}} of {{total}}',
  notRanked: 'Not ranked yet for {{name}}',
  notRankedNoName: 'Not ranked yet',
  score: 'score {{score}}',
  // The shared-sport line (README decision 5; the rule is G4's sharedWith).
  sharedLead: 'In {{other}}’s top {{band}} too.',
  sharedText: 'Something they could train for together.',
  sharedSwitch: 'Show {{other}}’s standings',
  // Positions.
  positions: 'Positions',
  positionPlace: 'of {{n}} positions',
  // What this sport uses.
  uses: 'What this sport uses',
  usesLot: 'a lot',
  usesSome: 'some',
  usesLittle: 'a little',
  usesNone: 'not used',
  needs: 'What it needs',
  notUsed: 'Not used: {{list}}.',
  usesUnknown: 'What this sport uses isn’t worked out yet.',
  usesLoading: 'Working out what this sport uses…',
  // A measure's state on the athlete's card.
  fromProfile: 'From the profile',
  editProfile: 'Edit profile',
  notUsedForRanking: 'not used for ranking',
  notSure: 'Not sure',
  didntTest: 'Didn’t test',
  empty: 'Empty',
  fill: 'fill to sharpen',
  combineDayBadge: 'Combine Day',
  requestedBadge: 'Requested',
  bookedCell: 'Booked · {{date}}',
  bookedCellNoDate: 'Booked',
  resultsPendingCell: 'Results on their way',
  coach: 'Measured by a coach',
  // At Combine Day.
  combineDay: 'At Combine Day',
  timesThree: 'A coach times these three. They add the last {{points}} sharpness points.',
  timesTwo: 'A coach times these two. They add the last {{points}} sharpness points.',
  timesOne: 'A coach times this one. It adds the last {{points}} sharpness points.',
  timesMany: 'A coach times these {{count}}. They add the last {{points}} sharpness points.',
  request: 'Request Combine Day',
  viewRequest: 'View request',
  requested: 'Requested {{date}}. We’ll contact you.',
  requestedNoDate: 'Requested. We’ll contact you.',
  askedToMoveBadge: 'Asked to move',
  askedToMove: 'We’ll call you.',
  bookedBadge: 'Booked',
  booked: '{{when}}.',
  resultsPending: 'Measured {{date}}. Results are on their way: we’ll tell you when they’re in.',
  resultsPendingNoDate: 'Measured. Results are on their way: we’ll tell you when they’re in.',
} as const;

export type SportDetailTextKey = keyof typeof TEXT;

/** The English defaults (`sportDetail.*` in public/locales/en, verdict aside). */
export const SPORT_DETAIL_TEXT: Readonly<Record<SportDetailTextKey, string>> = TEXT;

export const sdText = (key: SportDetailTextKey, t: Translate = defaultsOnly, options: Record<string, unknown> = {}): string =>
  t(`sportDetail.${key}`, { defaultValue: TEXT[key], ...options });

/** A copy key with "NoName" when there is no name (a guest card without one). */
function named(key: SportDetailTextKey, name: string | null, t: Translate, options: Record<string, unknown> = {}): string {
  return name ? sdText(key, t, { name, ...options }) : sdText(`${key}NoName` as SportDetailTextKey, t, options);
}

/** "Volleyball for Leo": the panel's accessible name. */
export const regionLabelText = (sport: string, name: string | null, t: Translate = defaultsOnly) => named('regionLabel', name, t, { sport });

/** "No. 2 of 33 for Leo"; "Not ranked yet for Leo" without a rank. */
export function rankLineText(rank: number | null, total: number | null, name: string | null, t: Translate = defaultsOnly): string {
  return rank === null || total === null ? named('notRanked', name, t) : named('rank', name, t, { rank, total });
}

/** "score 2.10"; null without a score. */
export const scoreLineText = (score: number | null, t: Translate = defaultsOnly) => (score === null ? null : sdText('score', t, { score: score.toFixed(2) }));

/** "A coach times these three. They add the last 35 sharpness points." */
export function combineDayIntroText(count: number, points: number, t: Translate = defaultsOnly): string {
  if (count === 1) return sdText('timesOne', t, { points });
  if (count === 2) return sdText('timesTwo', t, { points });
  if (count === 3) return sdText('timesThree', t, { points });
  return sdText('timesMany', t, { points, count });
}

/** A visit start as "10:30": from "10:30", "10:30:00" or an ISO date-time ("2027-03-13T10:30:00"). Null otherwise. */
export function startTimeText(startsAt: string | undefined): string | null {
  if (!startsAt) return null;
  const m = /(?:^|T)(\d{1,2}):(\d{2})/.exec(startsAt);
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
}

/** "Sat 13 Mar, 10:30, Riverside Gym." (proposed: G5's designs are pending). Parts that aren't known are left out. */
export function bookedText(scheduledOn: string | undefined, startsAt: string | undefined, placeName: string | undefined, t: Translate = defaultsOnly): string | null {
  const parts = [scheduledOn ? weekdayShortDate(scheduledOn) : null, startTimeText(startsAt), placeName?.trim() || null].filter((p): p is string => !!p);
  return parts.length === 0 ? null : sdText('booked', t, { when: parts.join(', ') });
}

/** "Requested 5 Dec. We'll contact you." */
export const requestedText = (requestedOn: string | undefined, t: Translate = defaultsOnly) =>
  (requestedOn ? sdText('requested', t, { date: shortDate(requestedOn) }) : sdText('requestedNoDate', t));

/** "Measured 13 Mar. Results are on their way: we'll tell you when they're in." (proposed) */
export const resultsPendingText = (scheduledOn: string | undefined, t: Translate = defaultsOnly) =>
  (scheduledOn ? sdText('resultsPending', t, { date: shortDate(scheduledOn) }) : sdText('resultsPendingNoDate', t));

/** A timed event's cell while booked: "Booked · 13 Mar" (G1's wording). */
export const bookedCellText = (date: string | null, t: Translate = defaultsOnly) =>
  (date ? sdText('bookedCell', t, { date: shortDate(date) }) : sdText('bookedCellNoDate', t));
