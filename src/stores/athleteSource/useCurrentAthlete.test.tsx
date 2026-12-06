import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resetClock, setClock } from '../../domain/clock';
import { bodiesFor, type CommandHandler, httpError, mockCommands, networkError } from '../../test/apiMock';
import { athletesResponse, evaluationResponse, valuesResponse } from '../../test/athleteFixtures';
import { sportCatalogDto } from '../../test/catalogueFixture';
import { makeAthleteSource } from '../../test/makeAthleteSource';
import { setAccount, startParentSession } from '../../test/sessions';
import { useAthleteStore } from '../AthleteStore';
import { useSportCatalogStore } from '../SportCatalogStore';

import { AthleteSourceProvider, GUEST_CARD_NOT_READY, readOnlySave, useCurrentAthlete } from '.';

const api = (overrides: Record<string, CommandHandler> = {}) => mockCommands({
  'athletes/getAthletes': () => athletesResponse(),
  'athletes/getAthleteValues': (b) => (b.includeHistory
    ? { latest: [], history: [{ measure: 'height', value: '148', notation: null, measuredOn: '2026-09-12', source: 'Home', createdAt: '2026-09-12T18:00:00Z' }] }
    : valuesResponse(b.athleteId as string)),
  'athletes/evaluateAthlete': (b) => evaluationResponse(b.athleteId as string),
  'athletes/saveAthleteValues': (b) => valuesResponse(b.athleteId as string, [
    { measure: 'weight', value: '39', notation: null, measuredOn: '2026-12-05', source: 'Home' },
  ]),
  ...overrides,
});

const stamp = [{ measure: 'weight', value: '39', measuredOn: '2026-12-05' }];

beforeEach(() => {
  localStorage.clear();
  setClock(() => new Date(2026, 11, 5, 12));
});
afterEach(() => resetClock());

describe('useCurrentAthlete: signedIn', () => {
  it('returns the selected athlete, loading until values and results arrive', async () => {
    api();
    setAccount('parent');
    await startParentSession();
    useAthleteStore.getState().selectAthlete('mia-id', 'tab');
    const { result } = renderHook(() => useCurrentAthlete());
    expect(result.current).toMatchObject({ kind: 'signedIn', status: 'loading', athleteId: 'mia-id', readOnly: false, remeasureAfterDays: 90 });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.athlete).toEqual({
      id: 'mia-id', name: 'Mia', colour: 'red', age: 11, gender: 'Female', plays: [{ sport: 'volleyball', position: null }],
      birthYear: 2015, birthMonth: 8,
    });
    expect(result.current.latest.age).toMatchObject({ value: '11', source: 'Profile' });
    expect(result.current.latest.gender).toMatchObject({ value: 'Female', source: 'Profile' });
    expect(result.current.results).toMatchObject({ sharpness: 61, metrics: { height_at_18: 165 }, total: 33 });
    // B4's ranked rows: Mia plays volleyball (1.71); basketball 3.9 is a gap > 1 away; the rest have no score.
    const rows = result.current.results?.rows ?? [];
    expect(rows).toHaveLength(33);
    expect(rows.slice(0, 2)).toMatchObject([
      { key: 'volleyball', slug: 'volleyball', score: 1.71, rank: 1, tier: 'top1', played: true },
      { key: 'basketball', score: 3.9, rank: 2, tier: 'top2', played: false },
    ]);
    expect(rows.slice(2).every((r) => r.rank === null && r.tier === 'unknown')).toBe(true);
  });

  it('stays loading until the catalogue is in, then ranks', async () => {
    useSportCatalogStore.getState().reset();
    let answer: (() => void) | null = null;
    api({ 'core/getSportCatalog': () => new Promise((resolve) => { answer = () => resolve(sportCatalogDto()); }) });
    setAccount('parent');
    await startParentSession();
    const { result } = renderHook(() => useCurrentAthlete());
    await waitFor(() => expect(result.current.results?.sports.length).toBe(3));
    expect(result.current.status).toBe('loading');
    expect(result.current.results).toMatchObject({ rows: [], total: null });
    act(() => answer?.());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.results?.total).toBe(33);
    expect(result.current.results?.rows[0]).toMatchObject({ key: 'basketball', rank: 1 });
  });

  it('follows the selection', async () => {
    api();
    setAccount('parent');
    await startParentSession();
    const { result } = renderHook(() => useCurrentAthlete());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.athlete?.name).toBe('Leo');
    act(() => { useAthleteStore.getState().selectAthlete('ava-id', 'tab'); });
    expect(result.current.athleteId).toBe('ava-id');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.athlete).toMatchObject({ name: 'Ava', age: 9 });
  });

  it('save resolves { latest, results } and the source shows the new values', async () => {
    const spy = api();
    setAccount('parent');
    await startParentSession();
    const { result } = renderHook(() => useCurrentAthlete());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    let outcome: Awaited<ReturnType<typeof result.current.save>> | undefined;
    await act(async () => { outcome = await result.current.save(stamp); });
    expect(outcome?.latest.weight.value).toBe('39');
    expect(outcome?.results.sharpness).toBe(61);
    expect(result.current.latest.weight.value).toBe('39');
    expect(bodiesFor(spy, 'athletes/saveAthleteValues')[0]).toEqual({ athleteId: 'leo-id', values: [{ measure: 'weight', value: '39', notation: null, measuredOn: '2026-12-05' }] });
    // After a save the list's `latest` (sharpness, lastHeightOn) is fetched again too.
    expect(bodiesFor(spy, 'athletes/getAthletes')).toHaveLength(2);
  });

  it.each([
    ['no response', () => networkError(), { kind: 'offline' }],
    ['401', () => httpError(401), { kind: 'unauthorized' }],
    ['403', () => httpError(403), { kind: 'unauthorized' }],
    ['429', () => httpError(429, {}, { 'retry-after': '30' }), { kind: 'rateLimited', retryAfterMs: 30_000 }],
    ['400', () => httpError(400, { errorCode: 'FacilityMeasure' }), { kind: 'invalid', code: 'FacilityMeasure' }],
    ['404', () => httpError(404), { kind: 'notFound' }],
    ['500', () => httpError(500), { kind: 'server' }],
  ])('save rejects on %s with %o', async (_name, error, expected) => {
    api({ 'athletes/saveAthleteValues': () => { throw error(); } });
    setAccount('parent');
    await startParentSession();
    const { result } = renderHook(() => useCurrentAthlete());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await expect(result.current.save(stamp)).rejects.toMatchObject(expected);
    expect(result.current.latest.weight).toBeUndefined();
  });

  it('a failed evaluation is an error state; refresh() loads again', async () => {
    let fail = true;
    const spy = api({ 'athletes/evaluateAthlete': (b) => { if (fail) throw httpError(500); return evaluationResponse(b.athleteId as string, 70); } });
    setAccount('parent');
    await startParentSession();
    const { result } = renderHook(() => useCurrentAthlete());
    await waitFor(() => expect(result.current.status).toBe('error'));
    fail = false;
    await act(() => result.current.refresh());
    expect(result.current.status).toBe('ready');
    expect(result.current.results?.sharpness).toBe(70);
    expect(bodiesFor(spy, 'athletes/getAthleteValues').length).toBeGreaterThanOrEqual(2);
  });

  it('loadHistory returns the rows', async () => {
    api();
    setAccount('parent');
    await startParentSession();
    const { result } = renderHook(() => useCurrentAthlete());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(await result.current.loadHistory()).toEqual([
      { measure: 'height', value: '148', notation: null, measuredOn: '2026-09-12', source: 'Home', createdAt: '2026-09-12T18:00:00Z' },
    ]);
  });

  it('GetAthletes failing makes the source an error, not an empty athlete', async () => {
    api({ 'athletes/getAthletes': () => { throw httpError(500); } });
    setAccount('parent');
    await startParentSession();
    const { result } = renderHook(() => useCurrentAthlete());
    expect(result.current).toMatchObject({ kind: 'signedIn', status: 'error', athleteId: null });
  });
});

describe('useCurrentAthlete: guest', () => {
  it('a signed-out visitor gets the guest kind: empty card until G6, never an API call', async () => {
    const spy = api();
    setAccount('guest');
    const { result } = renderHook(() => useCurrentAthlete());
    expect(result.current).toMatchObject({ kind: 'guest', status: 'ready', readOnly: false, athlete: null, results: null, latest: {} });
    await expect(result.current.save(stamp)).rejects.toMatchObject({ kind: 'invalid', code: GUEST_CARD_NOT_READY });
    await expect(result.current.refresh()).resolves.toBeUndefined();
    expect(await result.current.loadHistory()).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });

  it('is loading while the first user check runs', () => {
    setAccount('loading');
    const { result } = renderHook(() => useCurrentAthlete());
    expect(result.current).toMatchObject({ kind: 'guest', status: 'loading' });
  });

  it('staff (Admin-only) get the guest kind and no athlete calls', () => {
    const spy = api();
    setAccount('staff');
    const { result } = renderHook(() => useCurrentAthlete());
    expect(result.current.kind).toBe('guest');
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('useCurrentAthlete: a provided source (shared link, tests)', () => {
  const shared = makeAthleteSource({ kind: 'shared', readOnly: true, save: readOnlySave });
  const wrapper = ({ children }: { children: ReactNode }) => <AthleteSourceProvider source={shared}>{children}</AthleteSourceProvider>;

  it('wins over the signed-in source and starts no athlete call', async () => {
    const spy = api();
    setAccount('parent');
    const { result } = renderHook(() => useCurrentAthlete(), { wrapper });
    expect(result.current).toBe(shared);
    expect(result.current).toMatchObject({ kind: 'shared', readOnly: true });
    expect(result.current.athlete?.birthYear).toBeUndefined();
    expect(bodiesFor(spy, 'athletes/getAthleteValues')).toHaveLength(0);
  });

  it('a read-only save rejects with kind readOnly', async () => {
    setAccount('guest');
    const { result } = renderHook(() => useCurrentAthlete(), { wrapper });
    await expect(result.current.save(stamp)).rejects.toMatchObject({ kind: 'readOnly' });
  });
});
