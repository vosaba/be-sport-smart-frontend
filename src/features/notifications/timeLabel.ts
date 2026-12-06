import { daysBetween, isIsoDate, isoDate, shortDate } from '../../domain/dates';

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** The item's local day, YYYY-MM-DD: a date as is, a date-time (server items) in the browser's time zone. */
export function itemDay(date: string): string {
  if (isIsoDate(date)) return date;
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? isoDate(new Date(0)) : isoDate(parsed);
}

/**
 * The item's time (G1-C7): "Today"; the weekday ("Wed") within the last 6 days; else "5 Dec". A day after today
 * (a clock that moved back) reads as its date.
 */
export function timeLabel(date: string, today: Date, todayWord = 'Today'): string {
  const day = itemDay(date);
  const ago = daysBetween(day, today);
  if (ago === 0) return todayWord;
  if (ago > 0 && ago <= 6) {
    const [y, m, d] = day.split('-').map(Number);
    return WEEKDAYS_SHORT[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  }
  return shortDate(day);
}
