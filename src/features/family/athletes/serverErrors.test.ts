import { describe, expect, it } from 'vitest';

import { saveError } from '../../../api/errors';
import { StaticNamespace } from '../../../constants/LocalizationConstants';
import i18nForTests from '../../../test/i18nForTests';
import type { Translate } from '../../scorecard/translate';

import { combineDayRequestedOn, deleteErrorMessage, saveErrorMessage } from './serverErrors';

const t: Translate = (key, options) => i18nForTests.t(key, { ns: StaticNamespace, ...options }) as string;
const names = { sportName: (k: string) => `Sport:${k}`, positionName: (k: string) => `Pos:${k}` };
const msg = (code: string, data?: Record<string, unknown>, kind: Parameters<typeof saveError>[0] = 'invalid') =>
  saveErrorMessage(saveError(kind, { code, data }), t, names);

describe('saveErrorMessage: every B2 / B4 code of CreateAthlete and UpdateAthlete', () => {
  it.each([
    ['NameInvalid', { maxLength: '40' }, 'A name needs 1 to 40 characters.'],
    ['BirthDateInvalid', { minYear: '2001', maxYear: '2026' }, 'Pick a birth year from 2001 to 2026.'],
    ['BirthDateInFuture', {}, 'That birth month hasn’t come yet. Check the month and year.'],
    ['AgeOutOfRange', { minAge: '5', maxAge: '18' }, 'The rankings cover ages 5 to 18. Check the birth month and year.'],
    ['GenderInvalid', { options: 'Male,Female' }, 'Pick Girl or Boy.'],
    ['ColourInvalid', {}, 'Pick one of the six colours.'],
    ['PlaysInvalid', { reason: 'Shape', max: '5' }, 'Plays holds up to five sports, each once. Check the list.'],
    ['PlaysInvalid', { reason: 'UnknownSport', sport: 'quidditch' }, 'Sport:quidditch isn’t one of the sports we rank. Remove it and add the sport from the list.'],
    ['PlaysInvalid', { reason: 'UnknownPosition', sport: 'volleyball', position: 'setter' }, 'Pos:setter isn’t a position in Sport:volleyball. Pick one from the list.'],
    ['PlaysInvalid', undefined, 'Plays holds up to five sports, each once. Check the list.'],
    ['ConsentRequired', {}, 'Tick the consent box to add an athlete.'],
    ['AthleteLimitReached', { limit: '10' }, 'An account holds at most 10 athletes.'],
  ])('%s %o', (code, data, expected) => {
    expect(msg(code, data)).toBe(expected);
  });

  it('CatalogNotReady (503) and the kinds without a code', () => {
    expect(msg('CatalogNotReady', undefined, 'server')).toBe('The sport list is still loading. Try again in a moment.');
    expect(saveErrorMessage(saveError('offline'), t, names)).toMatch(/nothing was saved/);
    expect(saveErrorMessage(saveError('unauthorized'), t, names)).toBe('You’ve been signed out. Sign in again, then save.');
    expect(saveErrorMessage(saveError('notFound'), t, names)).toBe('This athlete isn’t on your account any more.');
    expect(saveErrorMessage(saveError('rateLimited'), t, names)).toBe('Too many tries. Wait a moment, then try again.');
    expect(saveErrorMessage(saveError('server'), t, names)).toBe('Something went wrong on our side. Nothing was saved. Try again.');
    expect(saveErrorMessage(saveError('invalid', { code: 'Unheard' }), t, names)).toBe('Something went wrong on our side. Nothing was saved. Try again.');
  });

  it('delete: a failure says so; CombineDayOpen carries its date', () => {
    expect(deleteErrorMessage(saveError('server'), t)).toBe('The card couldn’t be deleted. Try again.');
    expect(combineDayRequestedOn(saveError('invalid', { code: 'CombineDayOpen', data: { requestedOn: '2026-12-05' } }))).toBe('2026-12-05');
    expect(combineDayRequestedOn(saveError('invalid', { code: 'CombineDayOpen', data: { requestedOn: 'soon' } }))).toBeNull();
    expect(combineDayRequestedOn(saveError('invalid', { code: 'CombineDayOpen' }))).toBeNull();
  });
});
