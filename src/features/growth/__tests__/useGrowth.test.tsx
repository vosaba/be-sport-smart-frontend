import { act, renderHook, waitFor } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AVA_HISTORY, AVA_LATEST, avaSource, MIA_HISTORY, miaSource, row, TODAY,
} from '../../../domain/__tests__/fixtures/growthFixtures';
import type { AthleteSource, HistoryRow } from '../../../domain/athlete';
import { resetClock, setClock } from '../../../domain/clock';
import { AthleteSourceProvider } from '../../../stores/athleteSource';
import { useAthleteStore } from '../../../stores/AthleteStore';
import { useGrowth } from '../useGrowth';

// G3-C1: useGrowth reads the current athlete only through useCurrentAthlete() (a mocked source here, from the typed
// factory), the history only through loadHistory(); a fixed clock (5 Dec 2026).

beforeEach(() => setClock(() => TODAY));
afterEach(() => resetClock());

function renderGrowth(initial: AthleteSource) {
  let setSource: (s: AthleteSource) => void = () => undefined;
  function Wrapper({ children }: { children: ReactNode }) {
    const [source, set] = useState(initial);
    setSource = set;
    return <AthleteSourceProvider source={source}>{children}</AthleteSourceProvider>;
  }
  const hook = renderHook(() => useGrowth(), { wrapper: Wrapper });
  return { ...hook, setSource: (s: AthleteSource) => act(() => setSource(s)) };
}

const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

describe('useGrowth', () => {
  it('signed in: one loadHistory() call, metrics from results, remeasure from the source\'s interval', async () => {
    const loadHistory = vi.fn(() => Promise.resolve(AVA_HISTORY));
    const { result } = renderGrowth(avaSource({ loadHistory }));
    expect(result.current.status).toBe('loading');
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(loadHistory).toHaveBeenCalledTimes(1);
    const data = result.current.data!;
    expect(data.heights.map((h) => [h.date, h.cm, h.ageMonths])).toEqual([
      ['2026-02-07', 131.9, 109], ['2026-06-06', 133.8, 113], ['2026-09-05', 135.2, 116],
    ]);
    expect(data.latestWeight).toEqual({ kg: 30.5, date: '2026-09-05' });
    expect(data.metrics).toEqual({ bmi: 16.7, bmiAt18: 20.6, heightAt18: 163 });
    expect(data.velocity).toBe(3.3);
    expect(data.remeasure).toEqual({ due: true, dueOn: '2026-12-04' });
    expect(data.state.kind).toBe('history');
  });

  it('Mia: one height, not due', async () => {
    const { result } = renderGrowth(miaSource());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.data!.state.kind).toBe('oneHeight');
    expect(result.current.data!.remeasure).toEqual({ due: false, dueOn: '2026-12-11' });
  });

  it('a source with 30 days moves dueOn (the interval is the source\'s, never a literal)', async () => {
    const { result } = renderGrowth(miaSource({ remeasureAfterDays: 30 }));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.data!.remeasure).toEqual({ due: true, dueOn: '2026-10-12' });
  });

  it('guest: history is [], the latest height is the one point, and there is no remeasure', async () => {
    const loadHistory = vi.fn(() => Promise.resolve([] as HistoryRow[]));
    const latest = { height: { measure: 'height', value: '135', notation: null, measuredOn: null, source: 'Home' as const } };
    const { result } = renderGrowth(avaSource({ kind: 'guest', athleteId: 'guest-card', latest, loadHistory }));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const data = result.current.data!;
    expect(data.heights.map((h) => [h.date, h.cm])).toEqual([['2026-12-05', 135]]);
    expect(data.remeasure).toBeNull();
    expect(data.state.remeasure).toBeNull();
    expect(data.athleteId).toBe('guest-card');
  });

  it('reloads the history after a save (the source\'s latest values change) and after retry', async () => {
    const histories = [AVA_HISTORY, [...AVA_HISTORY, row('height', '2026-12-05', '136.4')]];
    let calls = 0;
    const loadHistory = vi.fn((): Promise<HistoryRow[]> => Promise.resolve(histories[Math.min(calls++, 1)]));
    const refresh = vi.fn(() => Promise.resolve());
    const first = avaSource({ loadHistory, refresh });
    const { result, setSource } = renderGrowth(first);
    await waitFor(() => expect(result.current.data?.heights).toHaveLength(3));

    // The source refreshed after a save: new latest values (a new object).
    setSource({ ...first, latest: { ...AVA_LATEST, height: { ...AVA_LATEST.height, value: '136.4', measuredOn: '2026-12-05' } } });
    await waitFor(() => expect(result.current.data?.heights).toHaveLength(4));
    expect(loadHistory).toHaveBeenCalledTimes(2);
    expect(result.current.data!.remeasure).toEqual({ due: false, dueOn: '2027-03-05' });

    act(() => result.current.retry());
    await waitFor(() => expect(loadHistory).toHaveBeenCalledTimes(3));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('an error keeps the last data and reports error; retry loads again', async () => {
    let fail = false;
    const loadHistory = vi.fn(() => (fail ? Promise.reject(new Error('offline')) : Promise.resolve(AVA_HISTORY)));
    const first = avaSource({ loadHistory });
    const { result, setSource } = renderGrowth(first);
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const before = result.current.data;

    fail = true;
    setSource({ ...first, latest: { ...AVA_LATEST } });
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.data?.heights).toEqual(before!.heights);

    fail = false;
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.status).toBe('ready'));
  });

  it('a source error keeps the last data', async () => {
    const first = avaSource();
    const { result, setSource } = renderGrowth(first);
    await waitFor(() => expect(result.current.status).toBe('ready'));
    setSource({ ...first, status: 'error' });
    expect(result.current.status).toBe('error');
    expect(result.current.data?.heights).toHaveLength(3);
  });

  it('an error on the first load: no data, status error', async () => {
    const { result } = renderGrowth(avaSource({ loadHistory: () => Promise.reject(new Error('server')) }));
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.data).toBeUndefined();
  });

  it('switching athletes: only the current athlete\'s data; a late answer for the old one is dropped', async () => {
    const avaHistory = deferred<HistoryRow[]>();
    const { result, setSource } = renderGrowth(avaSource({ loadHistory: () => avaHistory.promise }));
    const mia = miaSource();
    setSource(mia);
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await act(async () => avaHistory.resolve(AVA_HISTORY));
    expect(result.current.data!.athleteId).toBe('mia-id');
    expect(result.current.data!.subject.name).toBe('Mia');
    expect(result.current.data!.heights.map((h) => h.cm)).toEqual([148]);
  });

  it('never shows the previous athlete\'s data while the next one loads', async () => {
    const { result, setSource } = renderGrowth(avaSource());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const miaHistory = deferred<HistoryRow[]>();
    setSource(miaSource({ loadHistory: () => miaHistory.promise }));
    expect(result.current.data).toBeUndefined();
    expect(result.current.status).toBe('loading');
    await act(async () => miaHistory.resolve(MIA_HISTORY));
    expect(result.current.data!.athleteId).toBe('mia-id');
  });

  it('a newer Not sure height row does not count as the last height', async () => {
    const history = [...AVA_HISTORY, row('height', '2026-12-01', null, { notation: 'NotSure' })];
    const { result } = renderGrowth(avaSource({ loadHistory: () => Promise.resolve(history) }));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.data!.remeasure).toEqual({ due: true, dueOn: '2026-12-04' });
  });

  it('reads no AthleteStore state: the mocked source alone drives it', async () => {
    const spy = vi.spyOn(useAthleteStore, 'getState');
    const { result } = renderGrowth(avaSource());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(spy).not.toHaveBeenCalled();
  });
});
