import { afterEach, describe, expect, it } from 'vitest';

import { clearReturnTo, peekReturnTo, RETURN_TO_KEY, returnPath, storeReturnTo } from './returnPath';

afterEach(() => sessionStorage.clear());

describe('returnPath (G6-C2)', () => {
  it.each(['/standings', '/standings/volleyball?x=1', '/family?x=1', '/combine-day', '/'])('keeps %s', (path) => {
    expect(returnPath(path)).toBe(path);
  });

  it.each([
    '//evil.com', '//evil.com/path', 'https://evil.com', 'http://evil.com/x', 'javascript:alert(1)', 'evil.com', '', '/\\evil.com', '/\\\\evil.com',
    '/ //evil.com', '/\t/evil.com', 'standings',
  ])('rejects %j', (value) => {
    expect(returnPath(value)).toBeNull();
  });

  it.each(['/sign-in', '/sign-in?next=/family', '/sign-up', '/forgot-password', '/SIGN-IN', '/sign-in/', '/a/../sign-in'])('rejects the way-in page %s', (path) => {
    expect(returnPath(path)).toBeNull();
  });

  it('rejects nothing and non-strings', () => {
    expect(returnPath(null)).toBeNull();
    expect(returnPath(undefined)).toBeNull();
    expect(returnPath(`/${'a'.repeat(3000)}`)).toBeNull();
  });

  it('stores only a valid path, and clearing removes it', () => {
    storeReturnTo('/standings');
    expect(sessionStorage.getItem(RETURN_TO_KEY)).toBe('/standings');
    expect(peekReturnTo()).toBe('/standings');
    storeReturnTo('//evil.com');
    expect(sessionStorage.getItem(RETURN_TO_KEY)).toBeNull();
    storeReturnTo('/growth');
    clearReturnTo();
    expect(peekReturnTo()).toBeNull();
  });

  it('never trusts a stored value that is not valid any more', () => {
    sessionStorage.setItem(RETURN_TO_KEY, '//evil.com');
    expect(peekReturnTo()).toBeNull();
  });
});

describe('returnPath drops the fragment (G6-C7 rule: reset tokens live there)', () => {
  it('keeps path and query only', () => {
    expect(returnPath('/family?x=1#privacy')).toBe('/family?x=1');
  });
});
