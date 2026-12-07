import { describe, expect, it } from 'vitest';

import { afterSignInPath, safeNextPath, signInPath } from './returnPath';

// G6-C7: `next` is only ever a path of this app, so the sign-in page can't send anyone elsewhere.

describe('safeNextPath', () => {
  it.each([
    ['/scorecard', '/scorecard'],
    ['/standings/volleyball?x=1', '/standings/volleyball?x=1'],
    ['/family', '/family'],
    ['/growth#token', '/growth'],
    ['/', '/'],
  ])('keeps %s as %s', (raw, expected) => {
    expect(safeNextPath(raw)).toBe(expected);
  });

  it.each([
    ['https://evil.example/x'], ['//evil.example/x'], ['/\\evil.example'], ['\\\\evil.example'], ['javascript:alert(1)'],
    ['scorecard'], [''], ['/sign-in'], ['/sign-in?next=/x'], ['/sign-up'], ['/forgot-password'], ['/x\ny'], [null], [undefined],
  ])('refuses %s', (raw) => {
    expect(safeNextPath(raw as string | null | undefined)).toBeNull();
  });
});

describe('signInPath', () => {
  it('sets reason=expired and next=<current path>', () => {
    expect(signInPath({ reason: 'expired', next: '/scorecard?x=1' })).toBe('/sign-in?reason=expired&next=%2Fscorecard%3Fx%3D1');
  });

  it('leaves an unsafe next out', () => {
    expect(signInPath({ reason: 'expired', next: '//evil.example' })).toBe('/sign-in?reason=expired');
    expect(signInPath()).toBe('/sign-in');
  });
});

describe('afterSignInPath (the old sign-in page)', () => {
  it('goes to next when it is safe, else home', () => {
    expect(afterSignInPath('?reason=expired&next=%2Fstandings')).toBe('/standings');
    expect(afterSignInPath('?next=https%3A%2F%2Fevil.example')).toBe('/');
    expect(afterSignInPath('')).toBe('/');
  });
});
