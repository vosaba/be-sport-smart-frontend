import { describe, expect, it } from 'vitest';

import staticEn from '../../public/locales/en/translate.json';
import { saveError } from '../api/errors';
import { httpError, networkError } from '../test/apiMock';
import i18nForTests from '../test/i18nForTests';

import { API_ERROR_CODES, apiErrorMessage, apiErrorMessageKey } from './apiErrors';

// G6-C7: one map from the server's error code to a short line, filled from errorData; the server's own text is never
// shown, and for a 500 nothing it sent is.

const t = (key: string, options?: Record<string, unknown>) => i18nForTests.t(key, options) as string;
const message = (error: unknown) => apiErrorMessage(error, t);

const RAW = 'System.NullReferenceException at Bss.Core.Engine… Invalid email or password.';
const body = (code?: string, errorData?: Record<string, string>) => ({
  errorCode: code, code, errorMessage: RAW, detail: RAW, errorDetails: [RAW], errorData,
});

describe('server errors (5xx)', () => {
  it.each([500, 502, 503])('%s: the short message, never the server\'s text or code', (status) => {
    const text = message(httpError(status, body('InternalError', { step: 'athletes' })));
    expect(text).toBe('Something went wrong on our side. Try again in a moment.');
    expect(text).not.toContain('Exception');
  });

  it('a 500 with a code the app doesn\'t word itself is the short message too', () => {
    expect(message(httpError(500, body('ValueInvalid', { min: '1', max: '2' })))).toBe('Something went wrong on our side. Try again in a moment.');
  });

  it('the two 5xx codes the app words: CatalogNotReady (503) and DeleteAccountIncomplete (500)', () => {
    expect(message(httpError(503, body('CatalogNotReady')))).toBe('The sports are still loading. Try again in a few seconds.');
    expect(message(httpError(500, body('DeleteAccountIncomplete', { step: 'identity' })))).toBe('Sign in again to finish deleting your account.');
  });

  it('a plain Error (not an API answer) is the server message', () => {
    expect(message(new Error(RAW))).toBe('Something went wrong on our side. Try again in a moment.');
  });
});

describe('kinds', () => {
  it('no answer: offline', () => {
    expect(message(networkError())).toBe('You’re offline. Try again when you’re back online.');
  });

  it('401: signed out (never the server\'s "Invalid email or password.")', () => {
    expect(message(httpError(401, body()))).toBe('You’ve been signed out. Sign in to carry on.');
  });

  it('403: this account can\'t do that (not "signed out")', () => {
    expect(message(httpError(403, body()))).toBe('This account can’t do that.');
  });

  it('404: not here any more', () => {
    expect(message(httpError(404, body()))).toBe('That isn’t here any more. Reload the page.');
  });

  it('429: the wait from errorData.retryAfterSeconds or Retry-After, in seconds or minutes', () => {
    expect(message(httpError(429, body('RateLimited', { retryAfterSeconds: '42' })))).toBe('Too many tries. Try again in 42 seconds.');
    expect(message(httpError(429, body('RateLimited', { retryAfterSeconds: '600' })))).toBe('Too many tries. Try again in 10 minutes.');
    expect(message(httpError(429, {}, { 'retry-after': '30' }))).toBe('Too many tries. Try again in 30 seconds.');
    expect(message(httpError(429, {}))).toBe('Too many tries. Wait a minute and try again.');
  });

  it('a 400 with an unknown code, or none: the generic line', () => {
    expect(message(httpError(400, body('SomethingNew')))).toBe('That couldn’t be saved. Check it and try again.');
    expect(message(httpError(400, body()))).toBe('That couldn’t be saved. Check it and try again.');
  });

  it('a SaveError (already mapped by a store) reads the same', () => {
    expect(message(saveError('invalid', { code: 'AthleteLimitReached', data: { limit: '10' } }))).toBe('A family can have up to 10 athletes.');
    expect(message(saveError('readOnly'))).toBe('This card is read only.');
  });
});

describe('codes with values from errorData', () => {
  it.each([
    ['AgeOutOfRange', { minAge: '5', maxAge: '18' }, 'Athletes can be 5 to 18 years old.'],
    ['BirthDateInvalid', { minYear: '2008', maxYear: '2021' }, 'Pick a birth year between 2008 and 2021.'],
    ['NameInvalid', { maxLength: '40' }, 'Use a name of 1 to 40 characters.'],
    ['ValueInvalid', { min: '50', max: '230' }, 'That’s outside 50–230. Check the value.'],
    ['MeasuredOnInvalid', { earliest: '2025-12-05', latest: '2026-12-05' }, 'Pick a day between 5 Dec 2025 and 5 Dec 2026.'],
    ['CombineDayOpen', { requestedOn: '2026-12-05' }, 'There’s an open Combine Day request from 5 Dec 2026.'],
    ['CombineDayRequestLimit', { max: '5', hours: '24' }, 'Up to 5 requests in 24 hours. Try again later.'],
    ['TooManyTries', { retryAfterSeconds: '300' }, 'Too many tries. Try again in 5 minutes.'],
    ['DisplayNameInvalid', { maxLength: '60' }, 'Use a name of up to 60 characters.'],
  ])('%s %j', (code, data, expected) => {
    expect(message(httpError(400, body(code, data)))).toBe(expected);
  });

  it('a value missing or not the right shape: the plain line, never a blank or the raw value', () => {
    expect(message(httpError(400, body('AgeOutOfRange', { minAge: '5' })))).toBe('That age is outside what the card covers.');
    expect(message(httpError(400, body('CombineDayOpen', { requestedOn: 'not a date' })))).toBe('There’s an open Combine Day request.');
    expect(message(httpError(400, body('NameInvalid', { maxLength: '<b>40</b>' })))).toBe('Check the name.');
  });
});

describe('Combine Day staff codes (G5-C6, G5-C7)', () => {
  it.each([
    ['TicketNotBooked', { ticketId: 't1', status: 'Cancelled' }, 'Results can be entered for a booked ticket only.'],
    ['CombineDayAthleteRemoved', { ticketId: 't1' }, 'That athlete was removed, so there is nobody to save results for.'],
    ['CombineDayResultsChanged', { ticketId: 't1' }, 'Someone saved these results at the same moment. Reload to see them, then save again.'],
    ['CombineDayDateInvalid', { field: 'scheduledOn', today: '2026-12-07' }, 'Pick a date from 7 Dec 2026 on.'],
    ['CombineDayStartTimeInvalid', { field: 'startTime' }, 'Type the start time, like 10:30.'],
    ['TimeZoneUnknown', { field: 'timeZoneId' }, 'Pick a known time zone.'],
    ['CombineDayPlaceInvalid', { field: 'placeName', maxLength: '100' }, 'Type the place, up to 100 characters.'],
    ['StaffNoteInvalid', { field: 'note', maxLength: '500' }, 'Keep the note to 500 characters.'],
  ])('%s', (code, data, text) => {
    expect(message(httpError(400, body(code, data)))).toBe(text);
  });

  it.each([
    ['Count', {}, 'Enter between one and three results.'],
    ['Duplicate', { index: '1', measure: 'kick' }, 'That measure appears twice.'],
    ['NotFacility', { index: '0', measure: 'height' }, 'Combine Day doesn’t measure that.'],
    ['Missing', { index: '0', measure: 'kick' }, 'Type a value or switch on Didn’t test.'],
    ['ValueAndNotation', { index: '0', measure: 'kick' }, 'Type a value or switch on Didn’t test, not both.'],
    ['Notation', { index: '0', measure: 'kick' }, 'Only Didn’t test can be saved without a value.'],
    ['Value', { index: '0', measure: 'shuttle_run', min: '6', max: '30' }, 'Between 6 and 30 sec.'],
    ['Value', { index: '1', measure: 'throw', min: '3', max: '45' }, 'Between 3 and 45 m/s.'],
    ['Value', { index: '1', measure: 'throw', min: '', max: '' }, 'That value can’t be saved. Check it.'],
  ])('CombineDayResultsInvalid, reason %s %j', (reason, data, text) => {
    expect(message(httpError(400, body('CombineDayResultsInvalid', { field: 'results', reason, ...data })))).toBe(text);
  });

  it.each([
    ['Format', {}, 'Pick the day measured.'],
    ['BeforeVisit', { earliest: '2027-03-13' }, 'Pick the day of the visit, 13 Mar 2027, or later.'],
    ['Future', { latest: '2027-03-14' }, 'Pick 14 Mar 2027 or earlier: results can’t be dated in the future.'],
    ['Locked', { measuredOn: '2027-03-13' }, 'This ticket’s results are dated 13 Mar 2027. Corrections keep that day.'],
    ['OtherTicket', { measuredOn: '2027-03-13' }, 'Another visit of this athlete has results on 13 Mar 2027. Pick another day.'],
  ])('CombineDayMeasuredOnInvalid, reason %s', (reason, data, text) => {
    expect(message(httpError(400, body('CombineDayMeasuredOnInvalid', { field: 'measuredOn', reason, ...data })))).toBe(text);
  });

  it('an unknown reason, or a reason without its day, is the plain line, never the raw value', () => {
    expect(message(httpError(400, body('CombineDayResultsInvalid', { reason: 'Surprise' })))).toBe('Those results can’t be saved. Check them and try again.');
    expect(message(httpError(400, body('CombineDayMeasuredOnInvalid', { reason: 'Future' })))).toBe('That day can’t be used.');
  });

  it('an unknown ticket is the 404 line', () => {
    expect(message(httpError(404, { type: 'x', title: 'Not Found', status: 404 }))).toBe('That isn’t here any more. Reload the page.');
  });
});

describe('the map', () => {
  const en = staticEn as unknown as { apiErrors: Record<string, string> };

  it('every code has its message (and every variant) in the English translations', () => {
    const missing: string[] = [];
    for (const [code, entry] of Object.entries(API_ERROR_CODES)) {
      // A wait (seconds or minutes) has two variants of its key; every other key is used as is.
      const timed = code === 'RateLimited' || code === 'TooManyTries';
      const keys = timed ? [`${entry.key}_seconds`, `${entry.key}_minutes`] : [entry.key];
      if (entry.plain) keys.push(entry.plain);
      if (code === 'CombineDayResultsInvalid') {
        keys.push(...['Count', 'Duplicate', 'NotFacility', 'Missing', 'ValueAndNotation', 'Notation', 'Value', 'ValueRange'].map((r) => `${entry.key}_${r}`));
      }
      if (code === 'CombineDayMeasuredOnInvalid') keys.push(...['Format', 'BeforeVisit', 'Future', 'Locked', 'OtherTicket'].map((r) => `${entry.key}_${r}`));
      for (const key of keys) if (typeof en.apiErrors[key] !== 'string') missing.push(`${code}: ${key}`);
    }
    expect(missing).toEqual([]);
  });

  it('no message says "team"', () => {
    expect(Object.values(en.apiErrors).filter((m) => /\bteam\b/i.test(m))).toEqual([]);
  });

  it('keys and values for one failure', () => {
    expect(apiErrorMessageKey(httpError(400, body('ZipInvalid')))).toEqual({ key: 'zipInvalid', values: {} });
  });
});
