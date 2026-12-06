import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resetClock, setClock } from '../../domain/clock';
import { topSports } from '../../domain/sports/ranking';
import { bodiesFor, type CommandHandler, httpError, mockCommands } from '../../test/apiMock';
import { athletesResponse, ava, evaluationResponse, leo, mia, valuesResponse } from '../../test/athleteFixtures';
import { makeAthleteSource } from '../../test/makeAthleteSource';
import { setAccount, startParentSession } from '../../test/sessions';
import { useAthleteStore } from '../AthleteStore';

import { AthleteSourceProvider, useFamilyResults } from '.';

const api = (overrides: Record<string, CommandHandler> = {}) => mockCommands({
  'athletes/getAthletes': () => athletesResponse([mia, ava, leo]),
  'athletes/getAthleteValues': (b) => valuesResponse(b.athleteId as string),
  'athletes/evaluateAthlete': (b) => evaluationResponse(b.athleteId as string, b.athleteId === 'ava-id' ? 30 : 61),
  ...overrides,
});

beforeEach(() => {
  localStorage.clear();
  setClock(() => new Date(2026, 11, 5, 12));
});
afterEach(() => resetClock());

describe('useFamilyResults', () => {
  it('returns every athlete in family order, the current one included, with results and latest values', async () => {
    const spy = api();
    setAccount('parent');
    await startParentSession();
    useAthleteStore.getState().selectAthlete('mia-id', 'tab');
    const { result } = renderHook(() => useFamilyResults());
    expect(result.current.athletes.map((a) => a.name)).toEqual(['Leo', 'Mia', 'Ava']);
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(Object.keys(result.current.resultsById).sort()).toEqual(['ava-id', 'leo-id', 'mia-id']);
    expect(result.current.resultsById['ava-id'].sharpness).toBe(30);
    expect(result.current.latestById['leo-id'].height.value).toBe('172');
    expect(result.current.athletes[0]).toMatchObject({ id: 'leo-id', age: 14, colour: 'blue' });
    // Each athlete is evaluated once, from the cache afterwards.
    expect(bodiesFor(spy, 'athletes/evaluateAthlete')).toHaveLength(3);
  });

  it('gives each athlete B4\'s ranked rows, marked with their own plays, and keeps them stable across renders', async () => {
    api();
    setAccount('parent');
    await startParentSession();
    const { result, rerender } = renderHook(() => useFamilyResults());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const leo = result.current.resultsById['leo-id'];
    const mia = result.current.resultsById['mia-id'];
    expect(leo.total).toBe(33);
    expect(topSports(leo.rows, 5).map((r) => [r.key, r.rank, r.played])).toEqual([['basketball', 1, false], ['volleyball', 2, true]]);
    expect(leo.rows.find((r) => r.key === 'volleyball')?.positions.find((p) => p.played)?.key).toBe('volleyball_setter');
    expect(topSports(mia.rows, 5).map((r) => [r.key, r.rank, r.played])).toEqual([['volleyball', 1, true], ['basketball', 2, false]]);
    rerender();
    expect(result.current.resultsById['leo-id']).toBe(leo);
  });

  it('uses the cache: an athlete already evaluated is not evaluated again', async () => {
    const spy = api();
    setAccount('parent');
    await startParentSession();
    await useAthleteStore.getState().ensureResults('leo-id');
    const { result } = renderHook(() => useFamilyResults());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(bodiesFor(spy, 'athletes/evaluateAthlete').map((b) => b.athleteId).sort()).toEqual(['ava-id', 'leo-id', 'mia-id']);
  });

  it('fills in as results arrive; a failed evaluation makes the status an error', async () => {
    api({ 'athletes/evaluateAthlete': (b) => { if (b.athleteId === 'ava-id') throw httpError(500); return evaluationResponse(b.athleteId as string); } });
    setAccount('parent');
    await startParentSession();
    const { result } = renderHook(() => useFamilyResults());
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(Object.keys(result.current.resultsById).sort()).toEqual(['leo-id', 'mia-id']);
    // Per athlete (G4-C5): only Ava's card shows the error; the list itself answered.
    expect(result.current.statusById).toEqual({ 'leo-id': 'ready', 'mia-id': 'ready', 'ava-id': 'error' });
    expect(result.current.listStatus).toBe('ready');
  });

  it('carries GetAthletes\' per-athlete summary and the re-measure interval from the list, before any evaluation', async () => {
    api({ 'athletes/getAthletes': () => athletesResponse([mia, ava, leo], 120) });
    setAccount('parent');
    await startParentSession();
    const { result } = renderHook(() => useFamilyResults());
    expect(result.current.summaryById['leo-id']).toEqual(leo.latest);
    expect(result.current.summaryById['ava-id']).toEqual(ava.latest);
    expect(result.current.remeasureAfterDays).toBe(120);
    expect(result.current.statusById['mia-id']).toBe('loading');
    await waitFor(() => expect(result.current.statusById['mia-id']).toBe('ready'));
  });

  it('reports a failed GetAthletes as listStatus error', async () => {
    api({ 'athletes/getAthletes': () => { throw httpError(500); } });
    setAccount('parent');
    await startParentSession().catch(() => undefined);
    const { result } = renderHook(() => useFamilyResults());
    await waitFor(() => expect(result.current.listStatus).toBe('error'));
    expect(result.current.athletes).toEqual([]);
  });

  it('is empty for a guest', () => {
    const spy = api();
    setAccount('guest');
    const { result } = renderHook(() => useFamilyResults());
    expect(result.current).toMatchObject({ athletes: [], resultsById: {}, latestById: {} });
    expect(spy).not.toHaveBeenCalled();
  });

  it('is empty under a provided source (the shared link)', async () => {
    api();
    setAccount('parent');
    await startParentSession();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <AthleteSourceProvider source={makeAthleteSource({ kind: 'shared', readOnly: true })}>{children}</AthleteSourceProvider>
    );
    const { result } = renderHook(() => useFamilyResults(), { wrapper });
    expect(result.current.athletes).toEqual([]);
  });
});
