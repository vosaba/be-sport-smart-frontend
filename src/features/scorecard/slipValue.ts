// The entry slip's value logic (G1-C5), pure: which input a measure gets, reading and checking what the parent typed,
// the stepper, the hints under the field, the day's value to prefill, and the text for a refused save.
import type { Measure } from '../../api/core';
import type { LatestValue, Notation, SaveError, StampInput } from '../../domain/athlete';
import { shortDate, shortDateYear } from '../../domain/dates';
import { measureUnit } from '../../domain/measures';

import { optionKey } from './copy';
import { SAVE_ERROR, SAVE_ERROR_CODES, slipText } from './slipCopy';
import type { Translate } from './translate';

/** number → stepper; options → radio buttons (nothing preselected); boolean → Yes / No; text → a plain field. */
export type SlipInputKind = 'number' | 'options' | 'boolean' | 'text';

export function inputKindOf(measure: Pick<Measure, 'type' | 'options'>): SlipInputKind {
  if (measure.options.length > 0) return 'options';
  if (measure.type === 'Boolean') return 'boolean';
  if (measure.type === 'Number') return 'number';
  return 'text';
}

/** The values a Boolean measure stores (the server reads them with bool.TryParse). */
export const BOOLEAN_VALUES = ['true', 'false'] as const;

const NUMBER = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/;

/** "148", "135.2", "135,2" → the number; anything else → null. */
export function parseNumber(text: string): number | null {
  const s = text.trim();
  if (!NUMBER.test(s)) return null;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** The number as it is saved: a dot for decimals, no trailing dot, no leading plus. */
export function normaliseNumber(text: string): string {
  let s = text.trim().replace(',', '.').replace(/^\+/, '');
  if (s.endsWith('.')) s = s.slice(0, -1);
  if (s.startsWith('.')) s = `0${s}`;
  if (s.startsWith('-.')) s = `-0${s.slice(1)}`;
  return s;
}

/** 80 → "80", 5.5 → "5.5". */
const num = (n: number) => String(n);

export type ValueProblem = 'empty' | 'notNumber' | 'outOfRange' | 'notChosen';
export type ValueCheck = { ok: true; value: string } | { ok: false; problem: ValueProblem };

/** Checks the slip's value before a save; out of range (min/max from the measure) blocks the save. */
export function checkValue(measure: Pick<Measure, 'type' | 'options' | 'minValue' | 'maxValue'>, raw: string): ValueCheck {
  const kind = inputKindOf(measure);
  const text = raw.trim();
  if (kind === 'options' || kind === 'boolean') {
    const allowed: readonly string[] = kind === 'options' ? measure.options : BOOLEAN_VALUES;
    return allowed.includes(text) ? { ok: true, value: text } : { ok: false, problem: 'notChosen' };
  }
  if (text === '') return { ok: false, problem: 'empty' };
  if (kind === 'text') return { ok: true, value: text };
  const n = parseNumber(text);
  if (n === null) return { ok: false, problem: 'notNumber' };
  if ((measure.minValue !== null && n < measure.minValue) || (measure.maxValue !== null && n > measure.maxValue)) {
    return { ok: false, problem: 'outOfRange' };
  }
  return { ok: true, value: normaliseNumber(text) };
}

function decimalsOf(text: string): number {
  const i = text.replace(',', '.').indexOf('.');
  return i < 0 ? 0 : Math.min(2, text.length - i - 1);
}

/**
 * The stepper: one unit up or down (step 1), keeping the decimals typed. From an empty field it starts at `start`
 * (the last stamp), else the minimum, else 0. Stays inside min and max.
 */
export function stepValue(text: string, direction: 1 | -1, measure: Pick<Measure, 'minValue' | 'maxValue'>, start: string | null = null): string {
  const typed = parseNumber(text);
  const from = typed !== null ? text : start !== null && parseNumber(start) !== null ? start : null;
  const base = from !== null ? (parseNumber(from) as number) : measure.minValue ?? 0;
  const decimals = from !== null ? decimalsOf(from) : 0;
  let next = typed === null && from === null && measure.minValue !== null ? base : base + direction;
  if (measure.minValue !== null) next = Math.max(measure.minValue, next);
  if (measure.maxValue !== null) next = Math.min(measure.maxValue, next);
  return next.toFixed(decimals);
}

/** "Between 80 and 230 cm." when both ends are known; null otherwise. */
export function rangeText(measure: Pick<Measure, 'name' | 'minValue' | 'maxValue'>, t: Translate): string | null {
  if (measure.minValue === null || measure.maxValue === null) return null;
  return slipText('range', t, { min: num(measure.minValue), max: num(measure.maxValue), unit: measureUnit(measure.name) }).replace(/ \./, '.');
}

/** The inline line for a value the slip won't save. */
export function problemText(problem: ValueProblem, measure: Pick<Measure, 'name' | 'minValue' | 'maxValue'>, t: Translate): string {
  const unit = measureUnit(measure.name);
  const tidy = (s: string) => s.replace(/ \./g, '.');
  if (problem === 'outOfRange') {
    const { minValue: min, maxValue: max } = measure;
    if (min !== null && max !== null) return tidy(slipText('outOfRange', t, { min: num(min), max: num(max), unit }));
    if (min !== null) return tidy(slipText('belowMin', t, { min: num(min), unit }));
    return tidy(slipText('aboveMax', t, { max: num(max ?? 0), unit }));
  }
  return slipText(problem, t);
}

/** A latest value as the hint says it: "148 cm", "Medium build", "Yes". */
export function valueWords(measure: string, value: string, t: Translate): string {
  const unit = measureUnit(measure);
  if (value === 'true') return slipText('yes', t);
  if (value === 'false') return slipText('no', t);
  if (parseNumber(value) !== null) return unit ? `${value} ${unit}` : value;
  return t(optionKey(measure, value), { defaultValue: value });
}

/** "Last stamp: 148 cm on 12 Sep." (or the notation's line); null when the box was never stamped. */
export function lastStampText(latest: LatestValue | undefined, t: Translate): string | null {
  if (!latest || latest.source === 'Profile') return null;
  const date = latest.measuredOn ? shortDate(latest.measuredOn) : null;
  if (latest.notation) {
    if (!date) return null;
    return slipText(latest.notation === 'NotSure' ? 'lastNotSure' : 'lastDidntTest', t, { date });
  }
  if (latest.value === null || latest.value === '') return null;
  const value = valueWords(latest.measure, latest.value, t);
  return date ? slipText('lastStamp', t, { value, date }) : slipText('lastStampNoDate', t, { value });
}

/** What the slip starts with: that day's value or notation when one exists (saving replaces that day's row, B2). */
export interface SlipPrefill {
  value: string;
  notation: Notation | null;
}

export function prefillFromRow(row: Pick<LatestValue, 'value' | 'notation' | 'measuredOn'> | undefined, measuredOn: string): SlipPrefill | null {
  if (!row || row.measuredOn !== measuredOn) return null;
  return { value: row.notation ? '' : row.value ?? '', notation: row.notation };
}

/** The stamp the slip saves (B3b StampInput). */
export function stampOf(measure: string, measuredOn: string, entry: { value: string } | { notation: Notation }): StampInput {
  return 'notation' in entry ? { measure, notation: entry.notation, measuredOn } : { measure, value: entry.value, measuredOn };
}

const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : typeof v === 'number' ? String(v) : null);

/**
 * A refused save, in words. `invalid`: static `scorecard.saveError.<code>` with the server's errorData (ValueInvalid
 * with min and max, MeasuredOnInvalid with earliest and latest), else "That value can’t be saved. Check it and try
 * again.". Any other kind: "Couldn’t save. Try again." (G1-C6 replaces this with the offline queue.)
 */
export function saveErrorText(error: SaveError, measure: string, t: Translate): string {
  if (error.kind !== 'invalid') return t('scorecard.saveError.failed', { defaultValue: SAVE_ERROR.failed });
  const generic = () => t('scorecard.saveError.generic', { defaultValue: SAVE_ERROR.generic });
  const code = error.code;
  if (!code) return generic();
  const data = error.data ?? {};
  if (code === 'ValueInvalid') {
    const min = str(data.min);
    const max = str(data.max);
    if (min && max) {
      return t('scorecard.saveError.ValueInvalidRange', { defaultValue: SAVE_ERROR_CODES.ValueInvalidRange, min, max, unit: measureUnit(measure) }).replace(/ \./, '.');
    }
  }
  if (code === 'MeasuredOnInvalid') {
    const earliest = str(data.earliest);
    const latest = str(data.latest);
    if (earliest && latest) {
      try {
        return t('scorecard.saveError.MeasuredOnInvalid', { defaultValue: SAVE_ERROR_CODES.MeasuredOnInvalid, earliest: shortDateYear(earliest), latest: shortDateYear(latest) });
      } catch {
        return generic();
      }
    }
    return generic();
  }
  const fallback = SAVE_ERROR_CODES[code];
  return fallback ? t(`scorecard.saveError.${code}`, { defaultValue: fallback }) : t(`scorecard.saveError.${code}`, { defaultValue: generic() });
}
