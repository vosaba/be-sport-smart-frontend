import { describe, expect, it } from 'vitest';

import { saveError } from '../../api/errors';
import { StaticNamespace } from '../../constants/LocalizationConstants';
import type { LatestValue } from '../../domain/athlete';
import i18nForTests from '../../test/i18nForTests';

import { DESIGN_MEASURES } from './__fixtures__/designStates';
import { MEASURE } from './events';
import {
  checkValue, inputKindOf, lastStampText, normaliseNumber, parseNumber, prefillFromRow, problemText, rangeText, saveErrorText, stampOf,
  stepValue,
} from './slipValue';
import type { Translate } from './translate';

const t: Translate = (key, options) => i18nForTests.t(key, { ns: StaticNamespace, ...(options ?? {}) }) as string;
const m = (name: string) => DESIGN_MEASURES.find((x) => x.name === name)!;
const height = m(MEASURE.height);
const weight = m(MEASURE.weight);
const bodyType = m(MEASURE.bodyType);
const latest = (over: Partial<LatestValue>): LatestValue => ({ measure: MEASURE.height, value: '148', notation: null, measuredOn: '2026-09-12', source: 'Home', ...over });

describe('the slip’s value', () => {
  it('picks the input by measure: stepper, radio buttons, Yes / No, a plain field', () => {
    expect(inputKindOf(height)).toBe('number');
    expect(inputKindOf(bodyType)).toBe('options');
    expect(inputKindOf({ type: 'Boolean', options: [] })).toBe('boolean');
    expect(inputKindOf({ type: 'String', options: [] })).toBe('text');
  });

  it('reads numbers with a dot or a comma, and nothing else', () => {
    expect(parseNumber('148')).toBe(148);
    expect(parseNumber(' 135,2 ')).toBe(135.2);
    expect(parseNumber('.5')).toBe(0.5);
    for (const bad of ['', 'abc', '1e3', '1.2.3', '12cm', '--1']) expect(parseNumber(bad)).toBeNull();
    expect(normaliseNumber('135,2')).toBe('135.2');
    expect(normaliseNumber('148.')).toBe('148');
    expect(normaliseNumber('+.5')).toBe('0.5');
  });

  it('checks the value: range from the measure, choices from its list', () => {
    expect(checkValue(height, '149')).toEqual({ ok: true, value: '149' });
    expect(checkValue(height, '80')).toEqual({ ok: true, value: '80' });
    expect(checkValue(height, '79.9')).toEqual({ ok: false, problem: 'outOfRange' });
    expect(checkValue(height, '231')).toEqual({ ok: false, problem: 'outOfRange' });
    expect(checkValue(height, '')).toEqual({ ok: false, problem: 'empty' });
    expect(checkValue(height, 'tall')).toEqual({ ok: false, problem: 'notNumber' });
    expect(checkValue(weight, '-3')).toEqual({ ok: true, value: '-3' }); // no range known: the server decides
    expect(checkValue(bodyType, 'Mesomorph')).toEqual({ ok: true, value: 'Mesomorph' });
    expect(checkValue(bodyType, '')).toEqual({ ok: false, problem: 'notChosen' });
    expect(checkValue(bodyType, 'Huge')).toEqual({ ok: false, problem: 'notChosen' });
    expect(checkValue({ type: 'Boolean', options: [], minValue: null, maxValue: null }, 'true')).toEqual({ ok: true, value: 'true' });
  });

  it('steps by one, from the last stamp when empty, inside the range, keeping decimals', () => {
    expect(stepValue('', 1, height, '148')).toBe('149');
    expect(stepValue('', -1, height, '148')).toBe('147');
    expect(stepValue('150', 1, height, '148')).toBe('151');
    expect(stepValue('135.2', 1, weight)).toBe('136.2');
    expect(stepValue('230', 1, height)).toBe('230');
    expect(stepValue('', 1, height)).toBe('80');
    expect(stepValue('', -1, weight)).toBe('-1');
  });

  it('words the hints and problems', () => {
    expect(rangeText(height, t)).toBe('Between 80 and 230 cm.');
    expect(rangeText(weight, t)).toBeNull();
    expect(problemText('outOfRange', height, t)).toBe('That’s outside 80–230 cm. Check the unit?');
    expect(problemText('outOfRange', { name: 'wing_span', minValue: 0, maxValue: null }, t)).toBe('That’s below 0 cm. Check the unit?');
    expect(problemText('outOfRange', { name: 'grip', minValue: null, maxValue: 90 }, t)).toBe('That’s above 90. Check the unit?');
    expect(problemText('empty', height, t)).toBe('Type a value first, or choose Not sure or Didn’t test.');
    expect(lastStampText(latest({}), t)).toBe('Last stamp: 148 cm on 12 Sep.');
    expect(lastStampText(latest({ measure: MEASURE.bodyType, value: 'Mesomorph' }), t)).toBe('Last stamp: Medium build on 12 Sep.');
    expect(lastStampText(latest({ value: null, notation: 'NotSure' }), t)).toBe('Last marked not sure on 12 Sep.');
    expect(lastStampText(latest({ value: null, notation: 'DidntTest' }), t)).toBe('Last marked didn’t test on 12 Sep.');
    expect(lastStampText(latest({ measuredOn: null }), t)).toBe('Last stamp: 148 cm.');
    expect(lastStampText(latest({ source: 'Profile' }), t)).toBeNull();
    expect(lastStampText(undefined, t)).toBeNull();
  });

  it('prefills only that day’s value, and builds the stamp', () => {
    expect(prefillFromRow(latest({ measuredOn: '2026-12-05' }), '2026-12-05')).toEqual({ value: '148', notation: null });
    expect(prefillFromRow(latest({ measuredOn: '2026-12-05', value: null, notation: 'NotSure' }), '2026-12-05')).toEqual({ value: '', notation: 'NotSure' });
    expect(prefillFromRow(latest({}), '2026-12-05')).toBeNull();
    expect(stampOf('height', '2026-12-05', { value: '149' })).toEqual({ measure: 'height', value: '149', measuredOn: '2026-12-05' });
    expect(stampOf('height', '2026-12-05', { notation: 'DidntTest' })).toEqual({ measure: 'height', notation: 'DidntTest', measuredOn: '2026-12-05' });
  });

  it('words a refused save by kind and code', () => {
    expect(saveErrorText(saveError('invalid', { code: 'ValueInvalid', data: { min: '80', max: '230' } }), 'height', t)).toBe('That’s outside 80–230 cm. Check the unit?');
    expect(saveErrorText(saveError('invalid', { code: 'ProfileMeasure' }), 'age', t)).toBe('This comes from the profile. Edit the profile instead.');
    expect(saveErrorText(saveError('invalid', { code: 'ReadonlyMeasure' }), 'x', t)).toBe('This box can’t be changed here.');
    expect(saveErrorText(saveError('invalid', { code: 'MeasuredOnInvalid', data: { earliest: 'bad' } }), 'height', t)).toBe('That value can’t be saved. Check it and try again.');
    expect(saveErrorText(saveError('rateLimited'), 'height', t)).toBe('Couldn’t save. Try again.');
    expect(saveErrorText(saveError('unauthorized'), 'height', t)).toBe('Couldn’t save. Try again.');
  });
});
