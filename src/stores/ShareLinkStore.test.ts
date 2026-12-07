import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { bodiesFor, httpError, mockCommands } from '../test/apiMock';
import { setAccount } from '../test/sessions';

import { useAthleteStore } from './AthleteStore';
import { useShareLinkStore } from './ShareLinkStore';

// G6-C6: the read-only link per athlete. The code is in memory only.

const store = () => useShareLinkStore.getState();
const CODE = 'q'.repeat(22);

beforeEach(() => { store().reset(); });
afterEach(() => { store().reset(); });

describe('ShareLinkStore', () => {
  it('load asks once per athlete and keeps the answer', async () => {
    const api = mockCommands({ 'athletes/getAthleteShareLink': () => ({ active: true, createdAt: '2026-12-05T10:00:00Z' }) });
    await Promise.all([store().load('leo-id'), store().load('leo-id')]);
    await store().load('leo-id');
    expect(bodiesFor(api, 'athletes/getAthleteShareLink')).toEqual([{ athleteId: 'leo-id' }]);
    expect(store().byAthlete['leo-id']).toMatchObject({ status: 'ready', active: true, createdAt: '2026-12-05T10:00:00Z', code: null });
  });

  it('create keeps the code, revoke drops it, and revoke again is fine', async () => {
    mockCommands({
      'athletes/getAthleteShareLink': () => ({ active: false, createdAt: null }),
      'athletes/createAthleteShareLink': () => ({ code: CODE, createdAt: '2026-12-07T10:00:00Z' }),
      'athletes/revokeAthleteShareLink': () => undefined,
    });
    await store().load('leo-id');
    await expect(store().create('leo-id')).resolves.toBe(CODE);
    expect(store().byAthlete['leo-id']).toMatchObject({ active: true, code: CODE });
    await store().revoke('leo-id');
    await store().revoke('leo-id');
    expect(store().byAthlete['leo-id']).toMatchObject({ active: false, code: null, createdAt: null });
  });

  it('a reload of the status keeps this session’s code while the link is on, and drops it once it is off', async () => {
    let active = true;
    mockCommands({
      'athletes/getAthleteShareLink': () => ({ active, createdAt: '2026-12-07T10:00:00Z' }),
      'athletes/createAthleteShareLink': () => ({ code: CODE, createdAt: '2026-12-07T10:00:00Z' }),
    });
    await store().create('leo-id');
    await store().load('leo-id', { force: true });
    expect(store().byAthlete['leo-id'].code).toBe(CODE);
    active = false;
    await store().load('leo-id', { force: true });
    expect(store().byAthlete['leo-id']).toMatchObject({ active: false, code: null });
  });

  it('a failed load is an error entry and rejects; a failed create keeps the state and sets the error', async () => {
    mockCommands({ 'athletes/getAthleteShareLink': () => { throw httpError(500); } });
    await expect(store().load('leo-id')).rejects.toBeTruthy();
    expect(store().byAthlete['leo-id']).toMatchObject({ status: 'error' });
    mockCommands({
      'athletes/getAthleteShareLink': () => ({ active: false, createdAt: null }),
      'athletes/createAthleteShareLink': () => { throw httpError(500); },
    });
    await store().load('leo-id');
    await expect(store().create('leo-id')).rejects.toBeTruthy();
    expect(store().byAthlete['leo-id']).toMatchObject({ status: 'ready', active: false, code: null });
    expect(store().byAthlete['leo-id'].error).not.toBeNull();
  });

  it('never writes to storage', async () => {
    mockCommands({ 'athletes/createAthleteShareLink': () => ({ code: CODE, createdAt: '2026-12-07T10:00:00Z' }) });
    await store().create('leo-id');
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(CODE);
  });

  it('a different account (or sign-out) clears every entry', async () => {
    mockCommands({ 'athletes/createAthleteShareLink': () => ({ code: CODE, createdAt: '2026-12-07T10:00:00Z' }) });
    useAthleteStore.getState().startSession({ parentUserId: 'parent-a', active: true });
    await store().create('leo-id');
    expect(store().byAthlete['leo-id'].code).toBe(CODE);
    useAthleteStore.getState().startSession({ parentUserId: 'parent-b', active: true });
    expect(store().byAthlete).toEqual({});
    setAccount('guest');
  });
});
