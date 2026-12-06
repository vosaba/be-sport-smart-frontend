// The Family page's own copy rules (G4-C5). Pure: pass the static `t`.
import type { AthleteView, Gender } from '../../domain/athlete';
import { monthYear } from '../../domain/dates';
import { pronounsFor } from '../../domain/pronouns';
import type { Translate } from '../scorecard/translate';

/** From this many athletes the subtitle counts them ("6 athletes") instead of naming them. */
export const NAMES_UP_TO = 4;

/** "her" when every athlete is a girl, "his" when every one is a boy, else "their" (B3a's pronouns per athlete). */
export function groupPossessive(genders: readonly (Gender | null)[]): string {
  const each = genders.map((g) => pronounsFor(g).possessive);
  return each.length > 0 && each.every((p) => p === each[0]) ? each[0] : pronounsFor(null).possessive;
}

/** "Leo, Mia and Ava" (up to four names); "6 athletes" from five. */
export function familyNames(names: readonly string[], t: Translate): string {
  if (names.length > NAMES_UP_TO) return t('family.page.namesMany', { count: names.length });
  if (names.length <= 1) return names[0] ?? '';
  return t('family.page.namesList', { list: names.slice(0, -1).join(', '), last: names[names.length - 1] });
}

/** "Leo, Mia and Ava. Each has their own card, colour and standings." */
export function familySubtitle(athletes: readonly Pick<AthleteView, 'name' | 'gender'>[], t: Translate): string {
  return t('family.page.sub', {
    names: familyNames(athletes.map((a) => a.name ?? ''), t),
    possessive: groupPossessive(athletes.map((a) => a.gender)),
  });
}

export function genderWord(gender: Gender | null, t: Translate): string {
  if (gender === 'Female') return t('family.card.girl');
  if (gender === 'Male') return t('family.card.boy');
  return '';
}

/** "14 · Boy · born March 2012" (parts left out when unknown). */
export function athleteLine(a: Pick<AthleteView, 'age' | 'gender' | 'birthYear' | 'birthMonth'>, t: Translate): string {
  const parts = [
    a.age !== null ? String(a.age) : null,
    genderWord(a.gender, t) || null,
    a.birthYear && a.birthMonth ? t('family.card.born', { date: monthYear(a.birthYear, a.birthMonth) }) : null,
  ];
  return parts.filter(Boolean).join(' · ');
}

/** Family layout: the "Add another athlete" tile fills the last row when the count is not a multiple of three, below the limit. */
export function showAddTile(count: number, max: number): boolean {
  return count > 1 && count % 3 !== 0 && count < max;
}
