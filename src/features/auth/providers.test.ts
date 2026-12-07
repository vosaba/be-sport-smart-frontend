import { afterEach, describe, expect, it, vi } from 'vitest';

import { RETURN_TO_KEY } from '../../helpers/returnPath';
import { IMPORT_CONTEXT_KEY } from '../guest/importContext';

import { signInWithProvider } from './providers';

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('signInWithProvider', () => {
  it('keeps the page the parent came for, then leaves for the provider', () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { assign });
    signInWithProvider('google', '/standings');
    expect(sessionStorage.getItem(RETURN_TO_KEY)).toBe('/standings');
    expect(assign).toHaveBeenCalledTimes(1);
    expect(String(assign.mock.calls[0][0])).toMatch(/identity\/signInOAuth\?provider=google$/);
  });

  it('keeps nothing when there is no valid page, and clears an older one', () => {
    sessionStorage.setItem(RETURN_TO_KEY, '/growth');
    const assign = vi.fn();
    vi.stubGlobal('location', { assign });
    signInWithProvider('github', '//evil.com');
    expect(sessionStorage.getItem(RETURN_TO_KEY)).toBeNull();
    expect(String(assign.mock.calls[0][0])).toMatch(/provider=github$/);
  });

  it('keeps where the parent was going and why, for the guest-card import after the round trip (no name)', () => {
    vi.stubGlobal('location', { assign: vi.fn() });
    signInWithProvider('google', '/combine-day', 'combine-day');
    expect(JSON.parse(sessionStorage.getItem(IMPORT_CONTEXT_KEY) as string)).toEqual({ next: '/combine-day', intent: 'combine-day' });
  });
});
