// The results form's rules (G5-C9, G5-C7): three facility measures, each a number inside the measure's limits or "Didn't
// test", plus the day measured. Pure: the dialog owns the state, the server has the last word.
import type { Measure } from '../../../api/core';
import type { SaveResultsInput, StaffTicket } from '../../../domain/combineDayStaff';
import { KNOWN_MEASURES, measureUnit } from '../../../domain/measures';
import { apiErrorParts } from '../../../helpers/apiErrors';

export interface MeasureLimit {
  name: string;
  unit: string;
  min: number | null;
  max: number | null;
}

export interface ResultRow {
  measure: string;
  /** What is typed ("11.8"); empty when Didn't test is on. */
  text: string;
  dnt: boolean;
}

export interface ResultsFormState {
  /** YYYY-MM-DD. */
  measuredOn: string;
  rows: ResultRow[];
}

/** The facility measures from `GetAvailableMeasures({ includeFacility: true })`, in the scorecard's order. */
export function facilityLimits(measures: readonly Measure[]): MeasureLimit[] {
  const order = (name: string) => {
    const i = KNOWN_MEASURES.indexOf(name);
    return i === -1 ? KNOWN_MEASURES.length : i;
  };
  return measures
    .filter((m) => m.atFacility)
    .sort((a, b) => order(a.name) - order(b.name))
    .map((m) => ({ name: m.name, unit: measureUnit(m.name), min: m.minValue, max: m.maxValue }));
}

/** The limits line of a measure: "6 to 30 sec", "up to 45 m/s", "0.5 sec or more", or '' when there is nothing worth saying (a minimum of 0). */
export function limitsText(limit: MeasureLimit, t: (key: string, options?: Record<string, unknown>) => string): string {
  const { min, max, unit } = limit;
  const values = { min, max, unit };
  if (min !== null && max !== null) return t('combineDayStaff.results.limitsBetween', values);
  if (max !== null) return t('combineDayStaff.results.limitsMax', values);
  if (min !== null && min > 0) return t('combineDayStaff.results.limitsMin', values);
  return '';
}

/** The message under a value that is out of range, with the limits the form knows. */
export function rangeText(limit: MeasureLimit, t: (key: string, options?: Record<string, unknown>) => string): string {
  const { min, max, unit } = limit;
  const values = { min, max, measureUnit: unit };
  if (min !== null && max !== null) return t('apiErrors.combineDayResultsInvalid_ValueRange', values);
  return t(max !== null ? 'combineDayStaff.results.rangeMax' : 'combineDayStaff.results.rangeMin', { ...values, unit });
}

/** The form for a ticket: what is saved already, and "Measured on" from `results.measuredOn ?? scheduledOn`. */
export function initialResultsForm(ticket: StaffTicket, limits: readonly MeasureLimit[], today: string): ResultsFormState {
  const saved = new Map(ticket.results.values.map((v) => [v.measure, v]));
  return {
    measuredOn: ticket.results.measuredOn ?? ticket.scheduledOn ?? today,
    rows: limits.map((l) => {
      const v = saved.get(l.name);
      return { measure: l.name, text: v?.value ?? '', dnt: v?.notation === 'DidntTest' };
    }),
  };
}

/** A typed number as the server wants it ("11.8", invariant culture), or null when it isn't a plain number. */
export function parseNumber(text: string): number | null {
  const clean = text.trim().replace(',', '.');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(clean)) return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}

export type RowProblem = 'number' | 'range' | 'cleared';

/** What is wrong with one row, or null: blank is fine unless the measure already has a saved result (it can't be removed). */
export function rowProblem(row: ResultRow, limit: MeasureLimit, savedBefore: boolean): RowProblem | null {
  if (row.dnt) return null;
  if (row.text.trim() === '') return savedBefore ? 'cleared' : null;
  const n = parseNumber(row.text);
  if (n === null) return 'number';
  if ((limit.min !== null && n < limit.min) || (limit.max !== null && n > limit.max)) return 'range';
  return null;
}

/** A row that counts as entered: Didn't test, or a number inside the limits. */
export const isFilled = (row: ResultRow, limit: MeasureLimit): boolean => row.dnt || (row.text.trim() !== '' && rowProblem(row, limit, false) === null);

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
export const validDay = (day: string): boolean => ISO_DAY.test(day) && !Number.isNaN(Date.parse(`${day}T00:00:00Z`));

export interface FormCheck {
  rows: Record<string, RowProblem>;
  measuredOn: boolean;
  /** Nothing to save: no row is filled. */
  empty: boolean;
  ok: boolean;
}

export function checkForm(state: ResultsFormState, limits: readonly MeasureLimit[], ticket: StaffTicket): FormCheck {
  const savedBefore = new Set(ticket.results.values.map((v) => v.measure));
  const rows: Record<string, RowProblem> = {};
  let filled = 0;
  for (const row of state.rows) {
    const limit = limits.find((l) => l.name === row.measure);
    if (!limit) continue;
    const problem = rowProblem(row, limit, savedBefore.has(row.measure));
    if (problem) rows[row.measure] = problem;
    else if (isFilled(row, limit)) filled += 1;
  }
  const measuredOn = !validDay(state.measuredOn);
  const empty = filled === 0;
  return { rows, measuredOn, empty, ok: Object.keys(rows).length === 0 && !measuredOn && !empty };
}

/** How many of the form's measures have a value or Didn't test (saved ones included: the form starts with them). */
export function filledCount(state: ResultsFormState, limits: readonly MeasureLimit[]): number {
  return state.rows.filter((row) => {
    const limit = limits.find((l) => l.name === row.measure);
    return limit ? isFilled(row, limit) : false;
  }).length;
}

/** The command's body: every filled row (a save with one or two is a partial save), numbers with a decimal point. */
export function toSaveInput(ticketId: string, state: ResultsFormState, limits: readonly MeasureLimit[]): SaveResultsInput {
  const results: SaveResultsInput['results'] = [];
  for (const row of state.rows) {
    const limit = limits.find((l) => l.name === row.measure);
    if (!limit || !isFilled(row, limit)) continue;
    if (row.dnt) results.push({ measure: row.measure, notation: 'DidntTest' });
    else results.push({ measure: row.measure, value: String(parseNumber(row.text)) });
  }
  return { ticketId, measuredOn: state.measuredOn, results };
}


/**
 * Which field a refused save points at (G5-C7): CombineDayResultsInvalid names the item by `index` (into what was sent)
 * and `measure`; CombineDayMeasuredOnInvalid is the "Measured on" field. Anything else belongs to the whole form.
 */
export function serverFieldTarget(error: unknown, sent: SaveResultsInput['results']): { measure?: string; measuredOn?: boolean } {
  const { code, data } = apiErrorParts(error);
  if (code === 'CombineDayMeasuredOnInvalid') return { measuredOn: true };
  if (code !== 'CombineDayResultsInvalid') return {};
  const index = typeof data.index === 'string' || typeof data.index === 'number' ? Number(data.index) : NaN;
  const named = typeof data.measure === 'string' && data.measure ? data.measure : undefined;
  const byIndex = Number.isInteger(index) ? sent[index]?.measure : undefined;
  const measure = named ?? byIndex;
  return measure ? { measure } : {};
}
