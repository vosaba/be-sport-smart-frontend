// One next step per athlete on the Family cards (G4-C5): first match wins.
//   1 home boxes left              → "Fill the home boxes."         → Open {Name}’s scorecard
//   2 time to measure again        → "Measure {Name} again."        → Open {Name}’s scorecard
//   3 Combine Day waiting (G5)     → Requested / Booked / Results soon → View request (/combine-day)
//   4 timed events not all stamped → "Request Combine Day."         → Request Combine Day (/combine-day?a={id})
//   5 every box stamped            → "Every box is stamped."        → none
// Rows 2 and 5 are not drawn in the design; their copy is new (proposed). Row 3 never matches before G5-C8 (the
// stub status answers `none`). Pure: no React, no clock (pass `today`).
import type { Gender } from '../../domain/athlete';
import { shortDate, weekdayShortDate, type DateInput } from '../../domain/dates';
import { pronounsFor } from '../../domain/pronouns';
import { remeasureDue } from '../../domain/remeasure';
import { combineDayPhoneLine } from '../scorecard/combineDayCopy';
import { isWaitingPhase, type CombineDayPhaseInfo } from '../scorecard/combineDayPhase';
import type { ScorecardModel } from '../scorecard/model';
import type { Translate } from '../scorecard/translate';

export type WaitingPhase = 'requested' | 'booked' | 'resultsPending';

export type NextStep =
  | { kind: 'fillHome'; left: number; notSure: number }
  | { kind: 'measureAgain'; lastHeightOn: string }
  | { kind: 'combineDay'; phase: WaitingPhase; date: string | null }
  | { kind: 'requestCombineDay'; notSure: number; facilityPoints: number }
  | { kind: 'allStamped' };

export interface NextStepInput {
  /** G1-C2's scorecard model of the athlete (home boxes, "not sure" count, Combine Day phase, T boxes). */
  model: Pick<ScorecardModel, 'homeBoxesLeft' | 'notSureCount' | 'combineDay' | 'facilityPoints' | 'events'>;
  /** GetAthletes.latest.lastHeightOn. */
  lastHeightOn: string | null;
  /** GetAthletes.remeasureAfterDays. */
  remeasureAfterDays: number;
  today: DateInput;
}

/** True when every box of event T holds a coach value. */
function timedAllStamped(model: NextStepInput['model']): boolean {
  const t = model.events.find((e) => e.letter === 'T');
  return !!t && t.boxes.length > 0 && t.boxes.every((b) => b.state === 'coach');
}

export function nextStep({ model, lastHeightOn, remeasureAfterDays, today }: NextStepInput): NextStep {
  if (model.homeBoxesLeft > 0) return { kind: 'fillHome', left: model.homeBoxesLeft, notSure: model.notSureCount };
  if (lastHeightOn && remeasureDue({ lastHeightOn, remeasureAfterDays, today }).due) return { kind: 'measureAgain', lastHeightOn };
  const cd: CombineDayPhaseInfo = model.combineDay;
  if (isWaitingPhase(cd.phase)) return { kind: 'combineDay', phase: cd.phase as WaitingPhase, date: cd.date };
  if (!timedAllStamped(model)) return { kind: 'requestCombineDay', notSure: model.notSureCount, facilityPoints: model.facilityPoints };
  return { kind: 'allStamped' };
}

/** What the next-step box and the compact card's line say and do. */
export interface NextStepCopy {
  /** The bold headline without its full stop ("Fill the home boxes"); null for row 3 (a badge instead). */
  title: string | null;
  /** The sentence after it (desktop). */
  text: string;
  /** Row 3: the phase's badge ("Requested", "Booked", "Results soon"). */
  badge: string | null;
  /** The compact card's short line for row 3 ("We’ll contact you.", "Sat 13 Mar.", "Results on their way."). */
  phoneText: string | null;
  action:
    | { kind: 'scorecard'; text: string }
    | { kind: 'request'; text: string }
    | { kind: 'viewRequest'; text: string }
    | null;
}

/** "one", "two" … "ten"; digits from 11. */
export function countInWords(n: number, t: Translate): string {
  return n >= 0 && n <= 10 ? t(`family.numbers.${n}`) : String(n);
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function nextStepCopy(step: NextStep, athlete: { name: string; gender: Gender | null }, t: Translate): NextStepCopy {
  const { name } = athlete;
  const scorecard = { kind: 'scorecard' as const, text: t('family.next.openScorecard', { name }) };
  switch (step.kind) {
    case 'fillHome':
      return {
        title: t('family.next.fillHome.title'),
        text: step.notSure > 0
          ? t('family.next.fillHome.textNotSure', { count: step.left, notSure: step.notSure })
          : t('family.next.fillHome.text', { count: step.left }),
        badge: null,
        phoneText: null,
        action: scorecard,
      };
    case 'measureAgain':
      return {
        title: t('family.next.measureAgain.title', { name }),
        text: t('family.next.measureAgain.text', { possessive: capital(pronounsFor(athlete.gender).possessive), date: shortDate(step.lastHeightOn) }),
        badge: null,
        phoneText: null,
        action: scorecard,
      };
    case 'combineDay': {
      const { phase, date } = step;
      const shown = !date ? '' : phase === 'booked' ? weekdayShortDate(date) : shortDate(date);
      const key = date ? phase : `${phase}NoDate`;
      return {
        title: null,
        text: t(`family.next.combineDay.${key}`, { date: shown }),
        badge: combineDayPhoneLine(phase, t),
        phoneText: t(`family.next.combineDayPhone.${key}`, { date: shown }),
        action: { kind: 'viewRequest', text: t('family.next.viewRequest') },
      };
    }
    case 'requestCombineDay':
      return {
        title: t('family.next.request.title'),
        text: step.notSure > 0
          ? t('family.next.request.textNotSure', { count: step.notSure, words: countInWords(step.notSure, t), points: step.facilityPoints })
          : t('family.next.request.text', { points: step.facilityPoints }),
        badge: null,
        phoneText: null,
        action: { kind: 'request', text: t('family.next.request.button') },
      };
    case 'allStamped':
      return { title: t('family.next.allStamped.title'), text: t('family.next.allStamped.text'), badge: null, phoneText: null, action: null };
  }
}
