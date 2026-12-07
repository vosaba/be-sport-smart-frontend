// Small pure helpers for the Combine Day page's words and checks (G5-C8). Static i18n `combineDay.*`.
import { weekdayShortDate } from '../../domain/dates';
import type { Translate } from '../scorecard/translate';

import { type CombineDayTicket, DAYS, type Day } from './types';

/** "Sat, Sun": the days in week order. */
export const daysText = (days: readonly Day[]): string => DAYS.filter((d) => days.includes(d)).join(', ');

/** "Leo", "Leo and Ava", "Leo, Mia and Ava". */
export function namesText(names: readonly string[], t: Translate): string {
  if (names.length <= 1) return names[0] ?? '';
  return t('family.page.namesList', { list: names.slice(0, -1).join(', '), last: names[names.length - 1] });
}

/** "Sat 13 Mar, 10:30" (no time when the ticket has none); null without a date. */
export function whenText(ticket: Pick<CombineDayTicket, 'scheduledOn' | 'startTime'>): string | null {
  if (!ticket.scheduledOn) return null;
  const day = weekdayShortDate(ticket.scheduledOn);
  return ticket.startTime ? `${day}, ${ticket.startTime}` : day;
}

/** The ticket stub's parts: SAT / 13 / MAR / 10:30. */
export function stubParts(ticket: Pick<CombineDayTicket, 'scheduledOn' | 'startTime'>): { weekday: string; day: string; month: string; time: string } | null {
  if (!ticket.scheduledOn) return null;
  const [weekday, day, month] = weekdayShortDate(ticket.scheduledOn).split(' ');
  return { weekday, day, month, time: ticket.startTime ?? '' };
}

/** ZIP: 3 to 10 letters, digits, spaces or hyphens (the server's rule). */
export const zipValid = (zip: string): boolean => /^[A-Za-z0-9 -]{3,10}$/.test(zip.trim());

/** Phone: digits, spaces and + - ( ) only, at least 7 digits, at most 20 characters. */
export function phoneProblem(phone: string): 'digits' | 'chars' | null {
  const value = phone.trim();
  if (!/^[0-9 +\-()]*$/.test(value)) return 'chars';
  return value.replace(/\D/g, '').length >= 7 && value.length <= 20 ? null : 'digits';
}

/** The athlete's age line on a card: "14 · plays volleyball" (just the age on a phone or without a sport). */
export function cardLine(age: number | null, sport: string | null, t: Translate): string {
  if (age === null) return sport ? t('combineDay.card.line', { age: '', sport: sport.toLowerCase() }).replace(/^\s*·\s*/, '') : '';
  return sport ? t('combineDay.card.line', { age, sport: sport.toLowerCase() }) : t('combineDay.card.lineAge', { age });
}
