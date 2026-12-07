import { describe, expect, it } from 'vitest';

import { signInPath, signUpPath } from '../guestLinks';

describe('the guest\'s way to an account', () => {
  it('keeps the page the guest is on as `next`, with slashes readable', () => {
    expect(signInPath('/standings/volleyball')).toBe('/sign-in?next=/standings/volleyball');
    expect(signUpPath('/growth', 'growth')).toBe('/sign-up?next=/growth&intent=growth');
  });
  it('the landing leaves `next` out; nothing leaves a bare path', () => {
    expect(signInPath('/')).toBe('/sign-in');
    expect(signUpPath(null)).toBe('/sign-up');
    expect(signUpPath('/', 'add-athlete')).toBe('/sign-up?intent=add-athlete');
  });
  it('a query inside `next` is encoded, so it stays one value', () => {
    expect(signInPath('/scorecard?a=x')).toBe('/sign-in?next=/scorecard%3Fa%3Dx');
  });
});
