import { cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AthleteSource } from '../../../domain/athlete';
import { resetClock, setClock } from '../../../domain/clock';
import { AthleteSourceProvider } from '../../../stores/athleteSource';
import { useMeasuresStore } from '../../../stores/MeasuresStore';
import { useSportCatalogStore } from '../../../stores/SportCatalogStore';
import { bodiesFor, mockCommands } from '../../../test/apiMock';
import { AVA_LATEST, DESIGN_MEASURES } from '../../scorecard/__fixtures__/designStates';
import { useStandingsData } from '../useStandingsData';

import { allEqualScores, avaSource, MIA_SCORES, miaSource, resultsFor, setCatalogue } from './fixtures';

// G2-C3: the page's only data entry point reads the mocked source alone, for every kind, and G1's box counts.

const run = (source: AthleteSource) => renderHook(() => useStandingsData(), {
  wrapper: ({ children }: { children: ReactNode }) => <AthleteSourceProvider source={source}>{children}</AthleteSourceProvider>,
}).result.current;

beforeEach(() => {
  setClock(() => new Date(2026, 11, 5, 12));
  useMeasuresStore.setState({ status: 'ready', measures: DESIGN_MEASURES, error: null });
  setCatalogue();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  resetClock();
  useMeasuresStore.getState().reset();
  useSportCatalogStore.getState().reset();
});

describe('useStandingsData', () => {
  it.each(['signedIn', 'guest', 'shared'] as const)('%s: rows, total, latest and status from the source alone', (kind) => {
    const spy = mockCommands({});
    const source = miaSource({ kind, readOnly: kind === 'shared' });
    const data = run(source);
    expect(data).toMatchObject({ status: 'ready', total: 33, ranking: 'ranked', sharpness: 61, athlete: source.athlete, latest: source.latest });
    expect(data.rows).toBe(source.results!.rows);
    expect(data.measures).toBe(DESIGN_MEASURES);
    expect(spy).not.toHaveBeenCalled();
  });

  it('box counts come from G1’s buildScorecard: Ava has 4 filled, 5 open, home up to 65, Combine Day open', () => {
    expect(run(avaSource()).boxes).toEqual({ homeMax: 65, filled: 4, open: 5, facilityOpen: true });
    expect(run(avaSource({ latest: AVA_LATEST })).boxes.open).toBe(5);
  });

  it('ranking: ranked, notRanked (README decision 15), noScores', () => {
    expect(run(miaSource()).ranking).toBe('ranked');
    expect(run(miaSource({ results: resultsFor(allEqualScores(), []) })).ranking).toBe('notRanked');
    expect(run(miaSource({ results: resultsFor({}, []) })).ranking).toBe('noScores');
    expect(run(miaSource({ status: 'loading', results: null })).ranking).toBeNull();
  });

  it('status: loading until the source, the measure list and the total are in; error when any failed', () => {
    expect(run(miaSource({ status: 'loading' })).status).toBe('loading');
    expect(run(miaSource({ results: resultsFor(MIA_SCORES, [], { total: null, rows: [] }) })).status).toBe('loading');
    expect(run(miaSource({ status: 'error' })).status).toBe('error');
    useMeasuresStore.setState({ status: 'error', measures: [], error: { kind: 'server' } });
    expect(run(miaSource()).status).toBe('error');
  });

  it('a catalogue that keeps failing is an error, so the page offers Retry', () => {
    mockCommands({ 'core/getSportCatalog': () => new Promise(() => undefined) });
    useSportCatalogStore.setState({ status: 'waiting', catalogue: null, error: { kind: 'server' } });
    expect(run(miaSource({ status: 'loading', results: null })).status).toBe('error');
  });

  it('retry refreshes the source, and asks again for the measure list when it failed', () => {
    const refresh = vi.fn(() => Promise.resolve());
    const spy = mockCommands({ 'core/getAvailableMeasures': () => new Promise(() => undefined) });
    useMeasuresStore.setState({ status: 'error', measures: [], error: { kind: 'server' } });
    run(miaSource({ status: 'error', refresh })).retry();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(bodiesFor(spy, 'core/getAvailableMeasures')).toHaveLength(1);
  });

  it('profiles: countsMostFor and profilesReady from C2', () => {
    const data = run(miaSource());
    expect(data.profilesReady).toBe(true);
    expect(data.countsMostFor('volleyball')).toEqual(['height', 'wing_span']);
    expect(data.bySlug('libero')).toMatchObject({ sport: { key: 'volleyball' }, position: { key: 'libero' } });
    expect(data.atFacility('throw')).toBe(true);
    expect(data.atFacility('height')).toBe(false);
  });
});
