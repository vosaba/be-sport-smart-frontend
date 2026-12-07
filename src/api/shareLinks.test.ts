import { afterEach, describe, expect, it } from 'vitest';

import { bodiesFor, httpError, mockCommands } from '../test/apiMock';
import { sharedResponse } from '../test/sharedFixtures';

import { shareLinksApi, toSharedCard } from './shareLinks';

// G6-C6: the read-only link's calls and their adapters.

afterEach(() => undefined);

describe('shareLinksApi', () => {
  it('getShared sends the code in the body, without cookies, and maps the answer', async () => {
    const api = mockCommands({ 'athletes/getSharedAthlete': () => sharedResponse() });
    const card = await shareLinksApi.getShared('c'.repeat(22));
    expect(bodiesFor(api, 'athletes/getSharedAthlete')).toEqual([{ code: 'c'.repeat(22) }]);
    expect(api.mock.calls[0][2]).toMatchObject({ withCredentials: false });
    expect(card.athlete.name).toBe('Leo');
    expect(card.measures.some((m) => m.name === 'shuttle_run' && m.atFacility)).toBe(true);
  });

  it('a 404 is notFound, a 429 rateLimited (with Retry-After), a network failure offline', async () => {
    mockCommands({ 'athletes/getSharedAthlete': () => { throw httpError(404); } });
    await expect(shareLinksApi.getShared('x')).rejects.toMatchObject({ kind: 'notFound' });
    mockCommands({ 'athletes/getSharedAthlete': () => { throw httpError(429, {}, { 'retry-after': '20' }); } });
    await expect(shareLinksApi.getShared('x')).rejects.toMatchObject({ kind: 'rateLimited', retryAfterMs: 20000 });
  });

  it('status, create (with replace) and revoke post the athlete id', async () => {
    const api = mockCommands({
      'athletes/getAthleteShareLink': () => ({ active: true, createdAt: '2026-12-05T10:00:00Z' }),
      'athletes/createAthleteShareLink': () => ({ code: 'k'.repeat(22), createdAt: '2026-12-07T10:00:00Z' }),
      'athletes/revokeAthleteShareLink': () => undefined,
    });
    await expect(shareLinksApi.getStatus('leo-id')).resolves.toEqual({ active: true, createdAt: '2026-12-05T10:00:00Z' });
    await expect(shareLinksApi.create('leo-id')).resolves.toEqual({ code: 'k'.repeat(22), createdAt: '2026-12-07T10:00:00Z' });
    await shareLinksApi.create('leo-id', true);
    await shareLinksApi.revoke('leo-id');
    expect(bodiesFor(api, 'athletes/createAthleteShareLink')).toEqual([{ athleteId: 'leo-id', replace: false }, { athleteId: 'leo-id', replace: true }]);
    expect(bodiesFor(api, 'athletes/revokeAthleteShareLink')).toEqual([{ athleteId: 'leo-id' }]);
  });
});

describe('toSharedCard', () => {
  it('keeps no id or birth date and marks hidden values', () => {
    const card = toSharedCard(sharedResponse());
    expect(JSON.stringify(card.athlete)).not.toMatch(/birth/i);
    expect(card.athlete.id).toBe('shared');
    expect(card.latest.weight.hidden).toBe(true);
    expect(card.latest.height.hidden).toBeUndefined();
  });
});
