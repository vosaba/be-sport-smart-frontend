// Ordinals for position ranks ("1st of 6 positions"): the Intl.PluralRules ordinal category picks the static
// `sports.ordinal.<category>` text ("{{n}}st", "{{n}}nd", "{{n}}rd", "{{n}}th" in English).
import type { TFunction } from 'i18next';

import { StaticNamespace } from '../../constants/LocalizationConstants';

export type OrdinalCategory = Intl.LDMLPluralRule;

const rules = new Map<string, Intl.PluralRules>();

/** The ordinal category of n in a locale: en 1 → one, 2 → two, 3 → few, 4 → other, 11 → other, 21 → one. */
export function ordinalCategory(n: number, locale = 'en'): OrdinalCategory {
  let r = rules.get(locale);
  if (!r) {
    r = new Intl.PluralRules(locale, { type: 'ordinal' });
    rules.set(locale, r);
  }
  return r.select(n);
}

// English, the static file's text: used when no translate function is given (pure callers and tests).
const EN: Record<OrdinalCategory, string> = { zero: 'th', one: 'st', two: 'nd', few: 'rd', many: 'th', other: 'th' };

/**
 * "1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "101st".
 * With `t` (the static namespace's, e.g. from useStaticTranslation or useSportName), the text comes from
 * `sports.ordinal.<category>` in its language; without it, English.
 */
export function ordinal(n: number, t?: TFunction, locale = 'en'): string {
  const category = ordinalCategory(n, locale);
  if (!t) return `${n}${EN[category]}`;
  return t(`sports.ordinal.${category}`, { ns: StaticNamespace, n, defaultValue: `${n}${EN[category]}` });
}
