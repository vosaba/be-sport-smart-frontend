// The Combine Day copy, one set for every Scorecard state (G1-C4's copy table; G5-C8 points here and repeats none
// of it). Static i18n `scorecard.combineDay.*`. Dates: "5 Dec" in boxes, counts and phone lines; the weekday added in
// the booked foot ("Sat 13 Mar"); "5 December" in aria-labels. A missing date drops the date part. Only `none` and
// `requested` are drawn in the design; the other phases' words are proposed (README architect decision 13).
import { longDate, shortDate, weekdayShortDate } from '../../domain/dates';

import type { CombineDayPhase, CombineDayPhaseInfo } from './combineDayPhase';
import type { Translate } from './translate';

/** The phases a T box without a coach value can show (results: such a box reads as `none`). */
type BoxPhase = Exclude<CombineDayPhase, 'results'>;

const BOX = {
  none: 'At a facility',
  requested: 'Requested · {{date}}',
  requestedNoDate: 'Requested',
  booked: 'Booked · {{date}}',
  bookedNoDate: 'Booked',
  resultsPending: 'Measured · {{date}}',
  resultsPendingNoDate: 'Measured',
} as const;

const BOX_ARIA = {
  none: '{{measure}}, measured at a facility',
  requested: '{{measure}}, Combine Day requested on {{date}}',
  requestedNoDate: '{{measure}}, Combine Day requested',
  booked: '{{measure}}, Combine Day booked for {{date}}',
  bookedNoDate: '{{measure}}, Combine Day booked',
  resultsPending: '{{measure}}, measured at Combine Day on {{date}}, result on its way',
  resultsPendingNoDate: '{{measure}}, measured at Combine Day, result on its way',
} as const;

const FOOT = {
  none: 'A coach measures these three at a Combine Day.',
  requested: 'Requested {{date}}.',
  requestedNoDate: 'Requested.',
  booked: 'Booked for {{date}}.',
  bookedNoDate: 'Booked.',
  resultsPending: 'Measured {{date}}. Results are on their way.',
  resultsPendingNoDate: 'Measured. Results are on their way.',
  results: 'Measured by a coach on {{date}}.',
  resultsNoDate: 'Measured by a coach.',
  requestOne: 'Request one',
  combineDay: 'Combine Day',
} as const;

const PHONE = {
  none: 'At a facility',
  requested: 'Requested',
  booked: 'Booked',
  resultsPending: 'Results soon',
} as const;

const SLIP_BADGE = PHONE;

const SLIP_TEXT = {
  none: 'A coach measures {{measure}} at a Combine Day, with the other two timed events.',
  requested: 'Requested on {{date}}. We’ll contact you within 2 days.',
  requestedNoDate: 'Requested. We’ll contact you within 2 days.',
  booked: 'Booked for {{date}}.',
  bookedNoDate: 'Booked.',
  resultsPending: 'Measured on {{date}}. Results are on their way.',
  resultsPendingNoDate: 'Measured. Results are on their way.',
  results: 'Measured by a coach on {{date}}.',
  resultsNoDate: 'Measured by a coach.',
} as const;

/** A phase's key with "NoDate" when the date is unknown (none has no date part). */
function keyed(phase: string, date: string | null): string {
  return phase === 'none' || date ? phase : `${phase}NoDate`;
}

function word(group: string, table: Readonly<Record<string, string>>, key: string, t: Translate, options: Record<string, unknown> = {}): string {
  return t(`scorecard.combineDay.${group}.${key}`, { defaultValue: table[key], ...options });
}

/** A T box without a coach value shows `none` in the results phase. */
function boxPhase(phase: CombineDayPhase): BoxPhase {
  return phase === 'results' ? 'none' : phase;
}

/** The text in a T box without a coach value: "At a facility", "Requested · 5 Dec", "Booked · 13 Mar", "Measured · 13 Mar". */
export function combineDayBoxText(info: CombineDayPhaseInfo, t: Translate): string {
  const phase = boxPhase(info.phase);
  const date = phase === 'none' ? null : info.date;
  return word('box', BOX, keyed(phase, date), t, { date: date ? shortDate(date) : '' });
}

/** That box's aria-label: "Shuttle run, Combine Day requested on 5 December". */
export function combineDayBoxAria(info: CombineDayPhaseInfo, measure: string, t: Translate): string {
  const phase = boxPhase(info.phase);
  const date = phase === 'none' ? null : info.date;
  return word('boxAria', BOX_ARIA, keyed(phase, date), t, { measure, date: date ? longDate(date) : '' });
}

/** The icon of a T box without a coach value, its phone line and its T foot line. */
export function combineDayIcon(phase: CombineDayPhase): 'facility' | 'ticket' | 'check' {
  if (phase === 'results') return 'check';
  return phase === 'none' ? 'facility' : 'ticket';
}

export interface CombineDayFoot {
  /** "Requested 5 Dec." */
  text: string;
  /** The link after the text: "Request one" (to /combine-day?a={id}), "Combine Day" (to /combine-day), or none. */
  link: { kind: 'request' | 'combineDay'; text: string } | null;
  /** The gold "waiting" look (requested, booked, results pending) or the plain one. */
  waiting: boolean;
}

/** Event T's foot line (desktop column end, phone group end). */
export function combineDayFoot(info: CombineDayPhaseInfo, t: Translate): CombineDayFoot {
  const { phase } = info;
  if (phase === 'none') {
    return { text: word('foot', FOOT, 'none', t), link: { kind: 'request', text: word('foot', FOOT, 'requestOne', t) }, waiting: false };
  }
  const date = info.date;
  if (phase === 'results') {
    return { text: word('foot', FOOT, keyed('results', date), t, { date: date ? shortDate(date) : '' }), link: null, waiting: false };
  }
  const shown = !date ? '' : phase === 'booked' ? weekdayShortDate(date) : shortDate(date);
  return {
    text: word('foot', FOOT, keyed(phase, date), t, { date: shown }),
    link: { kind: 'combineDay', text: word('foot', FOOT, 'combineDay', t) },
    waiting: true,
  };
}

/** The phone line of a T box without a coach value: "At a facility", "Requested", "Booked", "Results soon". */
export function combineDayPhoneLine(phase: CombineDayPhase, t: Translate): string {
  return word('phone', PHONE, boxPhase(phase), t);
}

/**
 * C5's facility slip: badge and text by phase. `coachValue` is the box's coach value as text ("11.8 sec"), which
 * the results phase shows as its badge; a box without one reads as `none` then.
 */
export function facilitySlipCopy(info: CombineDayPhaseInfo, measure: string, t: Translate, coachValue: string | null = null): { badge: string; text: string } {
  if (coachValue !== null) {
    const date = info.date;
    return { badge: coachValue, text: word('slipText', SLIP_TEXT, keyed('results', date), t, { date: date ? shortDate(date) : '' }) };
  }
  const phase = boxPhase(info.phase);
  const date = phase === 'none' ? null : info.date;
  const shown = !date ? '' : phase === 'booked' ? weekdayShortDate(date) : shortDate(date);
  return {
    badge: word('slipBadge', SLIP_BADGE, phase, t),
    text: word('slipText', SLIP_TEXT, keyed(phase, date), t, { measure, date: shown }),
  };
}
