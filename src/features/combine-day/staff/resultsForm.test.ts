import { describe, expect, it } from 'vitest';

import { toStaffTicket } from '../../../api/combineDayStaff';
import { toMeasure } from '../../../api/core';
import { httpError } from '../../../test/apiMock';
import i18nForTests from '../../../test/i18nForTests';
import { booked, FACILITY_MEASURES, MIA } from '../../../test/staffCombineDayFixtures';

import {
  checkForm, facilityLimits, filledCount, initialResultsForm, limitsText, parseNumber, rangeText, rowProblem, serverFieldTarget, toSaveInput,
} from './resultsForm';

const t = (key: string, options?: Record<string, unknown>) => i18nForTests.t(key, options) as string;
const limits = facilityLimits(FACILITY_MEASURES.map((m) => toMeasure(m as never)));
const mia = (over = {}) => toStaffTicket(booked('t1', MIA, over));

describe('the three facility measures', () => {
  it('come from the measure list, facility only, in the scorecard order, with their unit and limits', () => {
    expect(limits.map((l) => [l.name, l.unit, l.min, l.max])).toEqual([['shuttle_run', 'sec', 6, 30], ['throw', 'm/s', 3, 45], ['kick', 'm/s', 3, 45]]);
    expect(limitsText(limits[0], t)).toBe('6 to 30 sec');
    expect(limitsText({ name: 'x', unit: 'sec', min: 0, max: null }, t)).toBe('');
    expect(limitsText({ name: 'x', unit: 'sec', min: null, max: 45 }, t)).toBe('up to 45 sec');
  });
});

describe('what is typed', () => {
  it.each([['11.8', 11.8], ['11,8', 11.8], [' 7 ', 7], ['.5', 0.5]])('%s is a number', (text, n) => expect(parseNumber(text)).toBe(n));
  it.each(['', 'abc', '1e3', '12 sec', '1.2.3', '--1'])('%j is not', (text) => expect(parseNumber(text)).toBeNull());

  it('a value outside the limits is a range problem; inside, or blank, or Didn’t test, is fine', () => {
    const [shuttle] = limits;
    expect(rowProblem({ measure: 'shuttle_run', text: '118', dnt: false }, shuttle, false)).toBe('range');
    expect(rowProblem({ measure: 'shuttle_run', text: '5.9', dnt: false }, shuttle, false)).toBe('range');
    expect(rowProblem({ measure: 'shuttle_run', text: '6', dnt: false }, shuttle, false)).toBeNull();
    expect(rowProblem({ measure: 'shuttle_run', text: '30', dnt: false }, shuttle, false)).toBeNull();
    expect(rowProblem({ measure: 'shuttle_run', text: 'fast', dnt: false }, shuttle, false)).toBe('number');
    expect(rowProblem({ measure: 'shuttle_run', text: '', dnt: false }, shuttle, false)).toBeNull();
    expect(rowProblem({ measure: 'shuttle_run', text: '', dnt: true }, shuttle, false)).toBeNull();
  });

  it('a saved result can be changed but not blanked: a result can’t be removed', () => {
    expect(rowProblem({ measure: 'shuttle_run', text: '', dnt: false }, limits[0], true)).toBe('cleared');
  });

  it('the range message names the limits and the unit', () => {
    expect(rangeText(limits[0], t)).toBe('Between 6 and 30 sec.');
    expect(rangeText({ name: 'x', unit: 'm/s', min: 3, max: null }, t)).toBe('At least 3 m/s.');
  });
});

describe('the form', () => {
  it('"Measured on" starts at the results day, else the ticket’s date', () => {
    expect(initialResultsForm(mia(), limits, '2027-03-20').measuredOn).toBe('2027-03-13');
    expect(initialResultsForm(mia({ results: { measuredOn: '2027-03-14', entered: 1, needed: 3, values: [] } }), limits, '2027-03-20').measuredOn).toBe('2027-03-14');
  });

  it('starts with what is saved: a value, or Didn’t test', () => {
    const ticket = mia({ results: { measuredOn: '2027-03-13', entered: 2, needed: 3, values: [
      { measure: 'shuttle_run', value: '11.8', notation: null, measuredOn: '2027-03-13' },
      { measure: 'kick', value: null, notation: 'DidntTest', measuredOn: '2027-03-13' }] } });
    const form = initialResultsForm(ticket, limits, '2027-03-20');
    expect(form.rows).toEqual([{ measure: 'shuttle_run', text: '11.8', dnt: false }, { measure: 'throw', text: '', dnt: false }, { measure: 'kick', text: '', dnt: true }]);
    expect(filledCount(form, limits)).toBe(2);
  });

  it('can’t be sent with nothing filled, a bad value or a bad day', () => {
    const ticket = mia();
    const form = initialResultsForm(ticket, limits, '2027-03-20');
    expect(checkForm(form, limits, ticket)).toMatchObject({ ok: false, empty: true });
    const bad = { ...form, rows: form.rows.map((r) => (r.measure === 'shuttle_run' ? { ...r, text: '118' } : r)) };
    expect(checkForm(bad, limits, ticket)).toMatchObject({ ok: false, rows: { shuttle_run: 'range' } });
    const day = { ...form, measuredOn: '13/03/2027', rows: form.rows.map((r) => (r.measure === 'kick' ? { ...r, dnt: true } : r)) };
    expect(checkForm(day, limits, ticket)).toMatchObject({ ok: false, measuredOn: true });
  });

  it('sends the filled rows only: a number as a decimal string, Didn’t test as the notation', () => {
    const ticket = mia();
    const form = initialResultsForm(ticket, limits, '2027-03-20');
    const filled = { ...form, rows: [{ measure: 'shuttle_run', text: '11,8', dnt: false }, { measure: 'throw', text: '', dnt: false }, { measure: 'kick', text: '', dnt: true }] };
    expect(checkForm(filled, limits, ticket).ok).toBe(true);
    expect(toSaveInput('t1', filled, limits)).toEqual({
      ticketId: 't1', measuredOn: '2027-03-13', results: [{ measure: 'shuttle_run', value: '11.8' }, { measure: 'kick', notation: 'DidntTest' }],
    });
  });
});

describe('a refused save points at a field', () => {
  const sent = [{ measure: 'shuttle_run', value: '11.8' }, { measure: 'kick', notation: 'DidntTest' as const }];
  const refused = (code: string, errorData: Record<string, string>) => httpError(400, { errorCode: code, code, errorData });

  it('CombineDayResultsInvalid names the item by measure, or by index into what was sent', () => {
    expect(serverFieldTarget(refused('CombineDayResultsInvalid', { reason: 'Value', index: '0', measure: 'shuttle_run' }), sent)).toEqual({ measure: 'shuttle_run' });
    expect(serverFieldTarget(refused('CombineDayResultsInvalid', { reason: 'Missing', index: '1' }), sent)).toEqual({ measure: 'kick' });
  });

  it('CombineDayMeasuredOnInvalid is the Measured on field; anything else is the whole form', () => {
    expect(serverFieldTarget(refused('CombineDayMeasuredOnInvalid', { reason: 'Future', latest: '2027-03-13' }), sent)).toEqual({ measuredOn: true });
    expect(serverFieldTarget(refused('CombineDayResultsInvalid', { reason: 'Count' }), sent)).toEqual({});
    expect(serverFieldTarget(refused('TicketNotBooked', { ticketId: 't1', status: 'Cancelled' }), sent)).toEqual({});
  });
});
