// Wording for the model's counts and box values (static i18n `scorecard.*`). Event T's count follows the Combine Day
// phase; its words live under `scorecard.combineDay.count.*`, next to the rest of C4's Combine Day copy table.
import type { EventCount, ScoreBox } from './model';
import type { Translate } from './translate';

const SEPARATOR = ' · ';

const COUNT_DEFAULTS = {
  profile: 'From {{name}}’s profile',
  profileNoName: 'From the profile',
  done: '{{done}} of {{total}}',
  notSure: '{{count}} not sure',
  didntTest: '{{count}} didn’t test',
} as const;

const TIMED_DEFAULTS = {
  none: 'At a facility',
  requested: 'Requested',
  booked: 'Booked',
  resultsPending: 'Results on their way',
  results: '{{done}} of {{total}} · by a coach',
} as const;

/**
 * The count under an event's name: S "From Mia’s profile"; M A R "3 of 3 · 2 not sure · 1 didn’t test" (the extras
 * only when > 0); T by phase ("At a facility", "Requested", "Booked", "Results on their way", "2 of 3 · by a coach").
 * `name` null (a guest card without a name) gives "From the profile".
 */
export function eventCountText(count: EventCount, name: string | null, t: Translate): string {
  switch (count.kind) {
    case 'profile':
      if (count.guest === 'waits') return t('guest.scorecard.countWaits');
      if (count.guest === 'card') return name ? t('guest.scorecard.countCard', { name }) : t('guest.scorecard.countCardNoName');
      return name
        ? t('scorecard.count.profile', { defaultValue: COUNT_DEFAULTS.profile, name })
        : t('scorecard.count.profileNoName', { defaultValue: COUNT_DEFAULTS.profileNoName });
    case 'boxes': {
      const parts = [t('scorecard.count.done', { defaultValue: COUNT_DEFAULTS.done, done: count.done, total: count.total })];
      if (count.notSure > 0) parts.push(t('scorecard.count.notSure', { defaultValue: COUNT_DEFAULTS.notSure, count: count.notSure }));
      if (count.didntTest > 0) parts.push(t('scorecard.count.didntTest', { defaultValue: COUNT_DEFAULTS.didntTest, count: count.didntTest }));
      return parts.join(SEPARATOR);
    }
    case 'timed':
      return t(`scorecard.combineDay.count.${count.phase}`, { defaultValue: TIMED_DEFAULTS[count.phase], done: count.coach, total: count.total });
  }
}

/** The static i18n key of an option's wording (falls back to the option as stored). */
export function optionKey(measure: string, option: string): string {
  return `measures.${measure}.options.${option}`;
}

/** A box's value as text: "148 cm", "135.2 cm", "11 yrs", "Girl", an option's wording. Null when the box has none. */
export function boxValueText(box: Pick<ScoreBox, 'measure' | 'display'>, t: Translate): string | null {
  const d = box.display;
  if (!d) return null;
  switch (d.kind) {
    case 'number':
      return d.unit ? `${d.text} ${d.unit}` : d.text;
    case 'gender':
      return t(`scorecard.value.${d.gender}`, { defaultValue: d.gender === 'Female' ? 'Girl' : 'Boy' });
    case 'option':
      return t(optionKey(box.measure, d.option), { defaultValue: d.option });
  }
}
