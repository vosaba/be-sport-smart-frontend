import { afterEach, describe, expect, it } from 'vitest';

import { httpError, networkError } from '../../test/apiMock';

import { toAuthError } from './authErrors';
import { looksLikeEmail, maskEmail } from './maskEmail';
import { passwordChecks, passwordMeetsRules } from './passwordRules';
import { forgetResetLink, takeResetLink } from './resetLink';

describe('toAuthError', () => {
  it('401 is the wrong pair, whatever the server wrote', () => {
    expect(toAuthError(httpError(401, { detail: 'Invalid email or password.' })).kind).toBe('wrongPair');
  });

  it('429 is too many tries, with the wait in seconds', () => {
    const error = toAuthError(httpError(429, { code: 'RateLimited' }, { 'retry-after': '900' }));
    expect(error).toMatchObject({ kind: 'tooManyTries', retryAfterSeconds: 900 });
    expect(toAuthError(httpError(429)).retryAfterSeconds).toBeUndefined();
  });

  it('a taken address is "emailUsed": by the Identity codes or by the description the server sends today', () => {
    expect(toAuthError(httpError(400, { code: 'DuplicateEmail' })).kind).toBe('emailUsed');
    expect(toAuthError(httpError(400, { code: 'DuplicateUserName' })).kind).toBe('emailUsed');
    expect(toAuthError(httpError(400, {
      errorCode: 'InvalidRequest', errorDetails: ['Username \'dana@parker.test\' is already taken.'], detail: 'Username \'dana@parker.test\' is already taken.',
    })).kind).toBe('emailUsed');
  });

  it('weak passwords keep Identity\'s messages as details', () => {
    const error = toAuthError(httpError(400, { errorCode: 'InvalidRequest', errorDetails: ['Passwords must have at least one digit (\'0\'-\'9\').'] }));
    expect(error.kind).toBe('invalid');
    expect(error.details).toHaveLength(1);
  });

  it('ResetLinkInvalid, offline and server', () => {
    expect(toAuthError(httpError(400, { errorCode: 'ResetLinkInvalid' })).kind).toBe('linkInvalid');
    expect(toAuthError(networkError()).kind).toBe('offline');
    expect(toAuthError(httpError(500)).kind).toBe('server');
    expect(toAuthError(new Error('boom')).kind).toBe('server');
  });
});

describe('password rules', () => {
  it('follows Identity\'s defaults', () => {
    const state = (value: string) => Object.fromEntries(passwordChecks(value).map((c) => [c.rule, c.ok]));
    expect(state('')).toEqual({ length: false, upper: false, lower: false, digit: false, symbol: false });
    expect(state('Tryout')).toEqual({ length: true, upper: true, lower: true, digit: false, symbol: false });
    expect(state('Tryout1')).toMatchObject({ digit: true, symbol: false });
    expect(state('Tryout1!')).toEqual({ length: true, upper: true, lower: true, digit: true, symbol: true });
    expect(state('Ab1!')).toMatchObject({ length: false });
  });

  it('meets the rules only when every item holds', () => {
    expect(passwordMeetsRules('Tryout-2026!')).toBe(true);
    expect(passwordMeetsRules('tryout-2026!')).toBe(false);
    expect(passwordMeetsRules('TRYOUT-2026!')).toBe(false);
    expect(passwordMeetsRules('Tryout2026')).toBe(false);
    expect(passwordMeetsRules('Tryout-abc')).toBe(false);
  });
});

describe('email helpers', () => {
  it('masks the local part and keeps the domain', () => {
    expect(maskEmail('dana@parker.test')).toBe('d…@parker.test');
    expect(maskEmail('  Dana.Parker@parker.test ')).toBe('D…@parker.test');
    expect(maskEmail('x')).toBe('x');
  });

  it('checks the shape only', () => {
    expect(looksLikeEmail('dana@parker.test')).toBe(true);
    expect(looksLikeEmail('dana@parker')).toBe(false);
    expect(looksLikeEmail('dana parker@x.test')).toBe(false);
    expect(looksLikeEmail('')).toBe(false);
  });
});

describe('takeResetLink', () => {
  afterEach(() => {
    forgetResetLink();
    window.history.replaceState(null, '', '/');
  });

  it('takes uid and token out of the address, clearing the fragment, and keeps them in memory', () => {
    window.history.replaceState(null, '', '/forgot-password#uid=U-1&token=abc_DEF-123');
    expect(takeResetLink()).toEqual({ userId: 'U-1', token: 'abc_DEF-123' });
    expect(window.location.hash).toBe('');
    expect(window.location.pathname).toBe('/forgot-password');
    // A second render asks again: the address is already clean, the link comes from memory.
    expect(takeResetLink()).toEqual({ userId: 'U-1', token: 'abc_DEF-123' });
    forgetResetLink();
    expect(takeResetLink()).toBeNull();
  });

  it('a page opened without a link has none; any other fragment is dropped too', () => {
    window.history.replaceState(null, '', '/forgot-password#something');
    expect(takeResetLink()).toBeNull();
    expect(window.location.hash).toBe('');
  });

  it('a fragment with only one of the two parts is no link', () => {
    window.history.replaceState(null, '', '/forgot-password#uid=U-1');
    expect(takeResetLink()).toBeNull();
    expect(window.location.hash).toBe('');
  });
});
