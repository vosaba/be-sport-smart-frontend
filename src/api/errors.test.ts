import { describe, expect, it } from 'vitest';

import { httpError, networkError } from '../test/apiMock';

import { isSaveError, readApiError, retryAfterMs, saveError, toSaveError } from './errors';

describe('toSaveError maps HTTP answers to SaveError kinds', () => {
  it.each([
    ['no response (network error)', networkError(), 'offline'],
    ['408', httpError(408), 'offline'],
    ['401', httpError(401), 'unauthorized'],
    ['403', httpError(403), 'unauthorized'],
    ['404', httpError(404), 'notFound'],
    ['429', httpError(429), 'rateLimited'],
    ['400', httpError(400, { errorCode: 'InvalidRequest' }), 'invalid'],
    ['409', httpError(409), 'invalid'],
    ['422', httpError(422), 'invalid'],
    ['500', httpError(500), 'server'],
    ['502', httpError(502), 'server'],
    ['503', httpError(503, { errorCode: 'CatalogNotReady' }), 'server'],
    ['a non-HTTP error', new Error('boom'), 'server'],
  ])('%s → %s', (_name, error, kind) => {
    const e = toSaveError(error);
    expect(e.kind).toBe(kind);
    expect(isSaveError(e)).toBe(true);
    expect(e).toBeInstanceOf(Error);
  });

  it('keeps the server error code for invalid answers (errorCode, or code)', () => {
    expect(toSaveError(httpError(400, { errorCode: 'FacilityMeasure', errorMessage: 'x' })).code).toBe('FacilityMeasure');
    expect(toSaveError(httpError(400, { code: 'CombineDayOpen' })).code).toBe('CombineDayOpen');
    expect(toSaveError(httpError(400, {})).code).toBeUndefined();
  });

  it('reads Retry-After as seconds or as an HTTP date', () => {
    expect(toSaveError(httpError(429, {}, { 'retry-after': '30' })).retryAfterMs).toBe(30_000);
    expect(toSaveError(httpError(429)).retryAfterMs).toBeUndefined();
    expect(retryAfterMs('Sat, 05 Dec 2026 12:00:10 GMT', Date.parse('Sat, 05 Dec 2026 12:00:00 GMT'))).toBe(10_000);
    expect(retryAfterMs('soon')).toBeUndefined();
  });

  it('passes a SaveError through unchanged', () => {
    const e = saveError('readOnly');
    expect(toSaveError(e)).toBe(e);
  });

  it('readApiError returns the code and errorData only', () => {
    const error = httpError(400, { errorCode: 'CombineDayOpen', errorData: { requestedOn: '2026-12-05' }, detail: 'raw' });
    expect(readApiError(error)).toEqual({ status: 400, code: 'CombineDayOpen', data: { requestedOn: '2026-12-05' } });
    expect(readApiError(new Error('x'))).toEqual({});
  });
});
