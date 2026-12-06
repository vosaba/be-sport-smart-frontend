// Calendar dates as the API sends them (YYYY-MM-DD, the parent's local date). Day arithmetic runs on UTC midnights,
// so daylight-saving changes never shift a day. Nothing here reads the clock: callers pass today.

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const DAY_MS = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A local Date (the browser's today) or a YYYY-MM-DD string. */
export type DateInput = Date | string;

/** A Date's local calendar day as YYYY-MM-DD. A string is checked and returned as is. */
export function isoDate(date: DateInput): string {
  if (typeof date === 'string') {
    parts(date);
    return date;
  }
  const y = String(date.getFullYear()).padStart(4, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parts(iso: string): [number, number, number] {
  const match = ISO_DATE.exec(iso);
  if (!match) throw new RangeError(`Not a YYYY-MM-DD date: ${iso}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function utcDay(date: DateInput): number {
  const [y, m, d] = parts(isoDate(date));
  return Date.UTC(y, m - 1, d);
}

/** A Date at local noon of the given day (a Date passes through), for helpers that take the browser's today. */
export function localDate(date: DateInput): Date {
  if (typeof date !== 'string') return date;
  const [y, m, d] = parts(date);
  return new Date(y, m - 1, d, 12);
}

/** The date `days` later (earlier when negative), as YYYY-MM-DD. */
export function addDays(date: DateInput, days: number): string {
  const t = new Date(utcDay(date) + days * DAY_MS);
  return `${String(t.getUTCFullYear()).padStart(4, '0')}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: DateInput, to: DateInput): number {
  return Math.round((utcDay(to) - utcDay(from)) / DAY_MS);
}

/** "5 Dec": boxes, counts, hints and phone lines. */
export function shortDate(date: DateInput): string {
  const [, m, d] = parts(isoDate(date));
  return `${d} ${MONTHS_SHORT[m - 1]}`;
}

/** "5 December": aria-labels. */
export function longDate(date: DateInput): string {
  const [, m, d] = parts(isoDate(date));
  return `${d} ${MONTHS_LONG[m - 1]}`;
}

/** "Sat 13 Mar": the booked Combine Day foot line. */
export function weekdayShortDate(date: DateInput): string {
  return `${WEEKDAYS_SHORT[new Date(utcDay(date)).getUTCDay()]} ${shortDate(date)}`;
}

/** "5 Sep 2026": the entry slip's "For …" line when the date is not today. */
export function shortDateYear(date: DateInput): string {
  const [y] = parts(isoDate(date));
  return `${shortDate(date)} ${y}`;
}

/** "March 2012": a birth month and year (Family cards: "born March 2012"). */
export function monthYear(year: number, month: number): string {
  return `${MONTHS_LONG[month - 1] ?? ''} ${year}`.trim();
}

/** True for a well-formed YYYY-MM-DD that names a real day. */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}
