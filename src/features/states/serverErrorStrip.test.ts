import { afterEach, describe, expect, it, vi } from 'vitest';

import { resetConnection, useConnectionStore } from '../../stores/ConnectionStore';
import { httpError, networkError } from '../../test/apiMock';
import i18nForTests from '../../test/i18nForTests';

import { announceFailure } from './serverErrorStrip';

// G6-C7: a refresh that failed while the page keeps its last results is worded by the shared map, never by the server.

const t = (key: string, options?: Record<string, unknown>) => i18nForTests.t(key, { ns: 'static', ...options }) as string;
const RAW = 'System.InvalidOperationException: boom at Bss.Core';
const options = { source: 'standings', lead: 'Couldn’t refresh the standings.', retry: vi.fn() };
const line = () => useConnectionStore.getState().serverError;

afterEach(() => resetConnection());

describe('announceFailure', () => {
  it('a 500: the short line, never the server\'s text', () => {
    announceFailure(httpError(500, { errorCode: 'InternalError', errorMessage: RAW, detail: RAW }), options, t);
    expect(line()).toMatchObject({ source: 'standings', lead: 'Couldn’t refresh the standings.', rest: 'These are the last ones we had.' });
    expect(JSON.stringify(line())).not.toContain('InvalidOperationException');
  });

  it('a 429: when to try again, from errorData', () => {
    announceFailure(httpError(429, { errorCode: 'RateLimited', errorMessage: RAW, errorData: { retryAfterSeconds: '20' } }), options, t);
    expect(line()?.rest).toBe('Too many tries. Try again in 20 seconds.');
  });

  it('no answer or a 401: nothing (the strip already says "offline" / "signed out"), and an older line goes', () => {
    announceFailure(httpError(500), options, t);
    announceFailure(networkError(), options, t);
    expect(line()).toBeNull();
    announceFailure(httpError(500), options, t);
    announceFailure(httpError(401, { errorCode: 'Unauthorized' }), options, t);
    expect(line()).toBeNull();
  });
});
