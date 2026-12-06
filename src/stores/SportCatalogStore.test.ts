import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bodiesFor, httpError, mockCommands, networkError } from '../test/apiMock';
import { sportCatalogDto } from '../test/catalogueFixture';

import { useMeasuresStore } from './MeasuresStore';
import { catalogueRetryDelay, profilesRefetchDelay, useSportCatalog, useSportCatalogStore, useSportProfiles } from './SportCatalogStore';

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

// Sport profiles (G2-C2): what each sport uses comes with the catalogue.
describe('sport profiles', () => {
  // GetAvailableMeasures({ includeFacility: true }) in its own order (measure order), facility events flagged.
  const measureList = ['age', 'gender', 'height', 'wing_span', 'weight', 'somatotype', 'jawline', 'blood_type', 'resting_hr', 'long_jump', 'shuttle_run', 'throw', 'kick']
    .map((name) => ({
      name, type: 'Number', minValue: null, maxValue: null, availability: ['shuttle_run', 'throw', 'kick'].includes(name) ? 'Facility' : 'NoRestriction',
      measurableByUser: true, options: [], atFacility: ['shuttle_run', 'throw', 'kick'].includes(name), points: 7,
    }));

  const volleyballUses = [
    { measure: 'height', level: 3 }, { measure: 'wing_span', level: 3 }, { measure: 'age', level: 2 },
    { measure: 'gender', level: 2 }, { measure: 'shuttle_run', level: 2 }, { measure: 'resting_hr', level: 1 },
  ];

  const catalogueWithProfiles = () => sportCatalogDto({
    uses: {
      volleyball: volleyballUses,
      volleyball_setter: [{ measure: 'throw', level: 3 }, { measure: 'height', level: 1 }],
      swimming: null, // the server couldn't profile it
      archery: [],
    },
  });

  beforeEach(() => useMeasuresStore.getState().reset());
  afterEach(() => useMeasuresStore.getState().reset());

  it('usesFor keeps the server order (level, then measure order); countsMostFor; positions have their own', async () => {
    mockCommands({ 'core/getSportCatalog': catalogueWithProfiles });
    const store = useSportCatalogStore.getState();
    expect(store.usesFor('volleyball')).toBeNull();
    await store.ensureLoaded();

    expect(useSportCatalogStore.getState().catalogue?.profilesReady).toBe(true);
    expect(store.usesFor('volleyball')).toEqual(volleyballUses);
    expect(store.countsMostFor('volleyball')).toEqual(['height', 'wing_span']);
    expect(store.usesFor('volleyball_setter')).toEqual([{ measure: 'throw', level: 3 }, { measure: 'height', level: 1 }]);
    expect(store.countsMostFor('volleyball_setter')).toEqual(['throw', 'height']);
    // Not profiled: null uses, no "what counts most"; profiled and using nothing: [].
    expect(store.usesFor('swimming')).toBeNull();
    expect(store.countsMostFor('swimming')).toEqual([]);
    expect(store.usesFor('archery')).toEqual([]);
    expect(store.usesFor('no_such_sport')).toBeNull();
    expect(store.countsMostFor('no_such_sport')).toEqual([]);
  });

  it('notUsedFor is the measure list (in its order, facility and profile measures included) minus uses', async () => {
    mockCommands({ 'core/getSportCatalog': catalogueWithProfiles, 'core/getAvailableMeasures': () => measureList });
    const store = useSportCatalogStore.getState();
    await store.ensureLoaded();
    expect(store.notUsedFor('volleyball')).toEqual([]); // measure list not loaded yet
    await useMeasuresStore.getState().ensureLoaded();

    expect(store.notUsedFor('volleyball')).toEqual(['weight', 'somatotype', 'jawline', 'blood_type', 'long_jump', 'throw', 'kick']);
    expect(store.notUsedFor('volleyball_setter')).toEqual(['age', 'gender', 'wing_span', 'weight', 'somatotype', 'jawline', 'blood_type', 'resting_hr', 'long_jump', 'shuttle_run', 'kick']);
    expect(store.notUsedFor('archery')).toEqual(measureList.map((m) => m.name));
    expect(store.notUsedFor('swimming')).toEqual([]); // not profiled: no "Not used" footer
  });

  it('while profilesReady is false, uses are null and requires still come with the catalogue', async () => {
    mockCommands({ 'core/getSportCatalog': () => sportCatalogDto({ profilesReady: false }) });
    const store = useSportCatalogStore.getState();
    await store.ensureLoaded();
    expect(useSportCatalogStore.getState()).toMatchObject({ status: 'ready', catalogue: { profilesReady: false, total: 33 } });
    expect(store.usesFor('volleyball')).toBeNull();
    expect(store.countsMostFor('volleyball')).toEqual([]);
    expect(store.notUsedFor('volleyball')).toEqual([]);
    expect(store.requiresFor('volleyball')).toEqual([]);
    expect(store.bySlug('libero')?.sport.key).toBe('volleyball');
  });

  it('refetches at 5, 15 and 45 s while profilesReady is false, then every 60 s while a page shows pips', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const readyFrom = 6;
    mockCommands({ 'core/getSportCatalog': () => { calls++; return calls < readyFrom ? sportCatalogDto({ profilesReady: false }) : catalogueWithProfiles(); } });
    const release = useSportCatalogStore.getState().retainProfiles();
    await flush();
    expect(calls).toBe(1);
    expect(useSportCatalogStore.getState().catalogue?.profilesReady).toBe(false);

    for (const [i, wait] of [5_000, 15_000, 45_000, 60_000, 60_000].entries()) {
      await vi.advanceTimersByTimeAsync(wait - 1);
      expect(calls).toBe(i + 1);
      await vi.advanceTimersByTimeAsync(1);
      await flush();
      expect(calls).toBe(i + 2);
    }

    // The sixth answer has profiles: no more refetches; the catalogue was never dropped meanwhile.
    expect(useSportCatalogStore.getState()).toMatchObject({ status: 'ready', profilesRetryAt: null, catalogue: { profilesReady: true } });
    expect(useSportCatalogStore.getState().usesFor('volleyball')).toEqual(volleyballUses);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(calls).toBe(6);
    release();
  });

  it('without a page showing pips, only the 5, 15 and 45 s refetches run', async () => {
    vi.useFakeTimers();
    let calls = 0;
    mockCommands({ 'core/getSportCatalog': () => { calls++; return sportCatalogDto({ profilesReady: false }); } });
    const release = useSportCatalogStore.getState().retain();
    await flush();
    await vi.advanceTimersByTimeAsync(5_000 + 15_000 + 45_000);
    await flush();
    expect(calls).toBe(4);
    expect(useSportCatalogStore.getState().profilesRetryAt).toBeNull();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(calls).toBe(4);

    // A page with pips arrives: it asks at once, then every 60 s.
    const releasePips = useSportCatalogStore.getState().retainProfiles();
    await flush();
    expect(calls).toBe(5);
    await vi.advanceTimersByTimeAsync(60_000);
    await flush();
    expect(calls).toBe(6);

    // It leaves: the 60 s refetches stop.
    releasePips();
    expect(useSportCatalogStore.getState().profilesRetryAt).toBeNull();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(calls).toBe(6);
    release();
  });

  it('a failed refetch keeps the catalogue and tries again on schedule', async () => {
    vi.useFakeTimers();
    let calls = 0;
    mockCommands({
      'core/getSportCatalog': () => {
        calls++;
        if (calls === 1) return sportCatalogDto({ profilesReady: false });
        if (calls === 2) throw networkError();
        return catalogueWithProfiles();
      },
    });
    const release = useSportCatalogStore.getState().retainProfiles();
    await flush();
    await vi.advanceTimersByTimeAsync(5_000);
    await flush();
    expect(calls).toBe(2);
    expect(useSportCatalogStore.getState()).toMatchObject({ status: 'ready', error: null, catalogue: { profilesReady: false } });
    await vi.advanceTimersByTimeAsync(15_000);
    await flush();
    expect(calls).toBe(3);
    expect(useSportCatalogStore.getState().catalogue?.profilesReady).toBe(true);
    release();
  });

  it('a catalogue with profiles is loaded once and never refetched', async () => {
    vi.useFakeTimers();
    const spy = mockCommands({});
    const release = useSportCatalogStore.getState().retainProfiles();
    await flush();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(bodiesFor(spy, 'core/getSportCatalog')).toHaveLength(1);
    expect(useSportCatalogStore.getState().profilesRetryAt).toBeNull();
    release();
  });

  it('profilesRefetchDelay: 5, 15, 45 s with any demand, then 60 s with pips only', () => {
    expect([0, 1, 2].map((n) => profilesRefetchDelay(n, 1, 0))).toEqual([5_000, 15_000, 45_000]);
    expect(profilesRefetchDelay(3, 1, 0)).toBeNull();
    expect(profilesRefetchDelay(3, 0, 1)).toBe(60_000);
    expect(profilesRefetchDelay(9, 2, 1)).toBe(60_000);
    expect(profilesRefetchDelay(0, 0, 0)).toBeNull();
  });

  it('useSportProfiles exposes profilesReady and the selectors, and updates when profiles arrive', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let calls = 0;
    mockCommands({
      'core/getSportCatalog': () => { calls++; return calls === 1 ? sportCatalogDto({ profilesReady: false }) : catalogueWithProfiles(); },
      'core/getAvailableMeasures': () => measureList,
    });
    const { result, unmount } = renderHook(() => useSportProfiles());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.profilesReady).toBe(false);
    expect(result.current.usesFor('volleyball')).toBeNull();
    expect(result.current.notUsedFor('volleyball')).toEqual([]);

    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
    await waitFor(() => expect(result.current.profilesReady).toBe(true));
    expect(result.current.usesFor('volleyball')).toEqual(volleyballUses);
    expect(result.current.countsMostFor('volleyball')).toEqual(['height', 'wing_span']);
    await waitFor(() => expect(result.current.notUsedFor('volleyball')).toEqual(['weight', 'somatotype', 'jawline', 'blood_type', 'long_jump', 'throw', 'kick']));
    unmount();
  });
});
