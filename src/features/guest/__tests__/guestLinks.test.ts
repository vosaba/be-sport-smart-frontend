import { describe, expect, it } from 'vitest';

import { signInPath, signUpPath, toAccountIntent } from '../guestLinks';

describe('the guest\'s way to an account', () => {
  it('keeps the page the guest is on as `next`, with slashes readable', () => {
    expect(signInPath('/standings/volleyball')).toBe('/sign-in?next=%2Fstandings%2Fvolleyball');
    expect(signUpPath('/growth', 'growth')).toBe('/sign-up?next=%2Fgrowth&intent=growth');
  });
  it('the landing leaves `next` out; nothing leaves a bare path', () => {
    expect(signInPath('/')).toBe('/sign-in');
    expect(signUpPath(null)).toBe('/sign-up');
    expect(signUpPath('/', 'add-athlete')).toBe('/sign-up?intent=add-athlete');
  });
  it('only an address inside the app is kept as `next`', () => {
    expect(signInPath('https://evil.test/')).toBe('/sign-in');
    expect(signUpPath('//evil.test')).toBe('/sign-up');
  });
  it('a query inside `next` is encoded, so it stays one value', () => {
    expect(signInPath('/scorecard?a=x')).toBe('/sign-in?next=%2Fscorecard%3Fa%3Dx');
  });
  it('Sign in carries the intent too, and only one of the three words counts', () => {
    expect(signInPath('/growth', 'growth')).toBe('/sign-in?next=%2Fgrowth&intent=growth');
    expect(signInPath(null, 'combine-day')).toBe('/sign-in?intent=combine-day');
    expect(toAccountIntent('add-athlete')).toBe('add-athlete');
    expect(toAccountIntent('Mia')).toBeNull();
    expect(toAccountIntent(null)).toBeNull();
  });
});
