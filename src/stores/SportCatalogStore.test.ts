import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bodiesFor, httpError, mockCommands, networkError } from '../test/apiMock';
import { sportCatalogDto } from '../test/catalogueFixture';

import { catalogueRetryDelay, useSportCatalog, useSportCatalogStore } from './SportCatalogStore';

const notReady = () => httpError(503, { errorCode: 'CatalogNotReady', errorData: { retryAfterSeconds: 2 } }, { 'retry-after': '2' });

/** Lets pending promise callbacks run under fake timers. */
const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

beforeEach(() => useSportCatalogStore.getState().reset());
afterEach(() => {
  useSportCatalogStore.getState().reset();
  vi.useRealTimers();
});

describe('SportCatalogStore', () => {
  it('loads once per session', async () => {
    const spy = mockCommands({});
    const [a, b] = await Promise.all([useSportCatalogStore.getState().ensureLoaded(), useSportCatalogStore.getState().ensureLoaded()]);
    const c = await useSportCatalogStore.getState().ensureLoaded();
    expect(a).toBe(b);
    expect(a).toBe(c);
    expect(bodiesFor(spy, 'core/getSportCatalog')).toEqual([{}]);
    expect(useSportCatalogStore.getState()).toMatchObject({ status: 'ready', error: null, failures: 0 });
    expect(a.total).toBe(33);
  });

  it('finds sports and positions by slug: stunt-cheer, volleyball-setter, libero', async () => {
    mockCommands({});
    const store = useSportCatalogStore.getState();
    expect(store.bySlug('stunt-cheer')).toBeNull();
    await store.ensureLoaded();
    expect(store.bySlug('stunt-cheer')).toMatchObject({ sport: { key: 'stunt_cheer', computation: null } });
    expect(store.bySlug('stunt-cheer')?.sport.positions.map((p) => p.key)).toEqual(['stunt_cheer_flyer', 'stunt_cheer_base', 'stunt_cheer_back_spot']);
    expect(store.bySlug('volleyball-setter')).toMatchObject({ sport: { key: 'volleyball' }, position: { key: 'volleyball_setter' } });
    expect(store.bySlug('libero')).toMatchObject({ sport: { key: 'volleyball' }, position: { key: 'libero' } });
    expect(store.byKey('football')?.positions).toHaveLength(5);
    expect(store.groupOfPosition('volleyball_rightside_hitter')?.key).toBe('volleyball');
    expect(store.requiresFor('volleyball')).toEqual([]);
  });

  it('retries a failure with backoff (2, 5, 15, 45 s, then every 60 s) while a page needs it', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const failUntil = 6;
    mockCommands({ 'core/getSportCatalog': () => { calls++; if (calls <= failUntil) throw httpError(500); return sportCatalogDto(); } });
    const release = useSportCatalogStore.getState().retain();
    await flush();
    expect(calls).toBe(1);
    expect(useSportCatalogStore.getState()).toMatchObject({ status: 'waiting', catalogue: null, failures: 1 });
    expect(useSportCatalogStore.getState().error).toMatchObject({ kind: 'server' });

    const waits = [2_000, 5_000, 15_000, 45_000, 60_000, 60_000];
    for (const [i, wait] of waits.entries()) {
      await vi.advanceTimersByTimeAsync(wait - 1);
      expect(calls).toBe(i + 1);
      await vi.advanceTimersByTimeAsync(1);
      await flush();
      expect(calls).toBe(i + 2);
    }
    expect(useSportCatalogStore.getState()).toMatchObject({ status: 'ready', failures: 0, error: null, retryAt: null });
    expect(useSportCatalogStore.getState().catalogue?.total).toBe(33);
    release();
  });

  it('retries a CatalogNotReady answer (503 while the server warms up) and keeps its code', async () => {
    vi.useFakeTimers();
    let calls = 0;
    mockCommands({ 'core/getSportCatalog': () => { calls++; if (calls === 1) throw notReady(); return sportCatalogDto(); } });
    const release = useSportCatalogStore.getState().retain();
    await flush();
    expect(useSportCatalogStore.getState().error).toMatchObject({ kind: 'server', code: 'CatalogNotReady', retryAfterMs: 2_000 });
    expect(useSportCatalogStore.getState().catalogue).toBeNull();
    await vi.advanceTimersByTimeAsync(2_000);
    await flush();
    expect(calls).toBe(2);
    expect(useSportCatalogStore.getState().status).toBe('ready');
    release();
  });

  it('never keeps an empty catalogue: it is "not ready" and retried', async () => {
    vi.useFakeTimers();
    let calls = 0;
    mockCommands({ 'core/getSportCatalog': () => { calls++; return calls === 1 ? { total: 0, sports: [] } : sportCatalogDto(); } });
    const release = useSportCatalogStore.getState().retain();
    await flush();
    expect(useSportCatalogStore.getState()).toMatchObject({ status: 'waiting', catalogue: null });
    expect(useSportCatalogStore.getState().error?.code).toBe('CatalogNotReady');
    await vi.advanceTimersByTimeAsync(2_000);
    await flush();
    expect(useSportCatalogStore.getState().catalogue?.sports).toHaveLength(33);
    release();
  });

  it('stops retrying when no page needs it, and starts again when one does', async () => {
    vi.useFakeTimers();
    let calls = 0;
    mockCommands({ 'core/getSportCatalog': () => { calls++; throw networkError(); } });
    const release = useSportCatalogStore.getState().retain();
    await flush();
    expect(useSportCatalogStore.getState().retryAt).not.toBeNull();
    release();
    expect(useSportCatalogStore.getState().retryAt).toBeNull();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(calls).toBe(1);
    const again = useSportCatalogStore.getState().retain();
    await flush();
    expect(calls).toBe(2);
    again();
  });

  it('ensureLoaded rejects with the attempt\'s SaveError; a later call tries again', async () => {
    let calls = 0;
    mockCommands({ 'core/getSportCatalog': () => { calls++; if (calls === 1) throw networkError(); return sportCatalogDto(); } });
    await expect(useSportCatalogStore.getState().ensureLoaded()).rejects.toMatchObject({ kind: 'offline' });
    expect(useSportCatalogStore.getState().retryAt).toBeNull();
    await expect(useSportCatalogStore.getState().retryNow()).resolves.toMatchObject({ total: 33 });
  });

  it('waits at least what the server asks', () => {
    expect([1, 2, 3, 4, 5, 9].map((n) => catalogueRetryDelay(n))).toEqual([2_000, 5_000, 15_000, 45_000, 60_000, 60_000]);
    expect(catalogueRetryDelay(1, 10_000)).toBe(10_000);
  });
});

describe('useSportCatalog', () => {
  it('loads on mount and gives the total and lookups', async () => {
    mockCommands({});
    const { result } = renderHook(() => useSportCatalog());
    expect(result.current.total).toBeNull();
    expect(result.current.bySlug('libero')).toBeNull();
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.total).toBe(33);
    expect(result.current.bySlug('libero')?.sport.key).toBe('volleyball');
    expect(result.current.byKey('team_handball')?.slug).toBe('team-handball');
    expect(result.current.groupOfPosition('softball_pitcher')?.key).toBe('softball');
    expect(result.current.requiresFor('softball_pitcher')).toEqual([]);
  });

  it('with active false it neither loads nor retries', async () => {
    const spy = mockCommands({});
    const { result } = renderHook(() => useSportCatalog(false));
    await act(async () => { await flush(); });
    expect(result.current.status).toBe('idle');
    expect(bodiesFor(spy, 'core/getSportCatalog')).toEqual([]);
  });
});
