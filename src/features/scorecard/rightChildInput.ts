// "Right child?" before a stamp saves (G1-C6): the inputs for C2's checkRightChild, from the current source.
import type { AthleteSource, HistoryRow, LatestValue } from '../../domain/athlete';

import { MEASURE } from './events';
import { checkRightChild, type RightChildFlag } from './rightChild';

/** The measures C2's check looks at; others save without a look at the history. */
export const RIGHT_CHILD_MEASURES: readonly string[] = [MEASURE.height, MEASURE.wingSpan, MEASURE.weight];

const numberOf = (value: string | null | undefined): number | null => {
  if (value === null || value === undefined || value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const valueOf = (row: LatestValue | undefined): number | null =>
  (row && !row.notation && row.source !== 'Profile' ? numberOf(row.value) : null);

export type LastValue = { value: number; measuredOn: string | null };

/**
 * The newest value of `measure` dated before `day` (the slip's measuredOn): the latest value when it is older than
 * that day; else (the latest row is that day's or later, or a notation) the history. Guests have no history, so their
 * latest value is used. History that can’t load (offline) gives none, so only the age table applies.
 */
export async function lastValueBefore(source: Pick<AthleteSource, 'kind' | 'latest' | 'loadHistory'>, measure: string, day: string): Promise<LastValue | null> {
  const latest = source.latest[measure];
  const fromLatest = valueOf(latest);
  if (source.kind !== 'signedIn') return fromLatest !== null ? { value: fromLatest, measuredOn: latest?.measuredOn ?? null } : null;
  if (!latest) return null;
  if (fromLatest !== null && latest.measuredOn && latest.measuredOn < day) return { value: fromLatest, measuredOn: latest.measuredOn };

  let rows: HistoryRow[];
  try {
    rows = await source.loadHistory();
  } catch {
    return null;
  }
  let best: HistoryRow | null = null;
  for (const row of rows) {
    if (row.measure !== measure || row.notation || row.measuredOn >= day || numberOf(row.value) === null) continue;
    if (!best || row.measuredOn > best.measuredOn || (row.measuredOn === best.measuredOn && row.createdAt > best.createdAt)) best = row;
  }
  return best ? { value: numberOf(best.value)!, measuredOn: best.measuredOn } : null;
}

/** Runs C2's check for one stamp of the slip; null when the value looks like this athlete's. */
export async function rightChildFlag(source: Pick<AthleteSource, 'kind' | 'latest' | 'loadHistory' | 'athlete'>, measure: string, value: string, day: string): Promise<RightChildFlag | null> {
  const n = numberOf(value);
  if (n === null || !RIGHT_CHILD_MEASURES.includes(measure)) return null;
  const last = await lastValueBefore(source, measure, day);
  return checkRightChild({
    measure,
    value: n,
    age: source.athlete?.age ?? null,
    last,
    latestHeight: valueOf(source.latest[MEASURE.height]),
    today: day,
  });
}
