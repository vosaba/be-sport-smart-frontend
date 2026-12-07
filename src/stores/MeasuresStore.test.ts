import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useMeasureHelpers } from '../hooks/useMeasureHelpers';
import { bodiesFor, httpError, mockCommands } from '../test/apiMock';

import { useMeasuresStore } from './MeasuresStore';

vi.mock('../i18', () => import('../test/i18nForTests'));
vi.mock('react-i18next', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-i18next')>();
  const { default: i18n } = await import('../test/i18nForTests');
  return { ...actual, useTranslation: (ns?: string) => actual.useTranslation(ns, { i18n }) };
});

const measures = [
  { name: 'height', type: 'Number', minValue: null, maxValue: null, availability: 'NoRestriction', measurableByUser: true, options: [], points: 10 },
  { name: 'shuttle_run', type: 'Number', minValue: 0, maxValue: null, availability: 'Facility', measurableByUser: true, options: [], atFacility: true, points: 13 },
  { name: 'kick', type: 'Number', minValue: 0, maxValue: null, availability: 'Facility', measurableByUser: true, options: [] },
  { name: 'gender', type: 'String', minValue: null, maxValue: null, availability: 'NoRestriction', measurableByUser: true, options: ['Male', 'Female'] },
];

beforeEach(() => useMeasuresStore.getState().reset());

describe('MeasuresStore', () => {
  it('asks GetAvailableMeasures with includeFacility: true, once per session', async () => {
    const spy = mockCommands({ 'core/getAvailableMeasures': () => measures });
    const [a, b] = await Promise.all([useMeasuresStore.getState().ensureLoaded(), useMeasuresStore.getState().ensureLoaded()]);
    await useMeasuresStore.getState().ensureLoaded();
    expect(a).toBe(b);
    expect(bodiesFor(spy, 'core/getAvailableMeasures')).toEqual([{ includeFacility: true }]);
    expect(useMeasuresStore.getState().status).toBe('ready');
  });

  it('maps atFacility (or the Facility availability) and points', async () => {
    mockCommands({ 'core/getAvailableMeasures': () => measures });
    const list = await useMeasuresStore.getState().ensureLoaded();
    expect(list.map((m) => [m.name, m.atFacility, m.points])).toEqual([
      ['height', false, 10], ['shuttle_run', true, 13], ['kick', true, null], ['gender', false, null],
    ]);
  });

  it('a failure is an error state; retry loads again', async () => {
    let fail = true;
    mockCommands({ 'core/getAvailableMeasures': () => { if (fail) throw httpError(500); return measures; } });
    await expect(useMeasuresStore.getState().ensureLoaded()).rejects.toMatchObject({ kind: 'server' });
    expect(useMeasuresStore.getState().status).toBe('error');
    fail = false;
    await useMeasuresStore.getState().retry();
    expect(useMeasuresStore.getState().measures).toHaveLength(4);
  });

  it('useMeasureHelpers loads the list and gives labels, units and icons', async () => {
    mockCommands({ 'core/getAvailableMeasures': () => measures });
    const { result } = renderHook(() => useMeasureHelpers());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.measure('shuttle_run')?.atFacility).toBe(true);
    expect(result.current.label('shuttle_run')).toBe('Shuttle run');
    expect(result.current.label('wing_span')).toBe('Wing span');
    expect(result.current.unit('height')).toBe('cm');
    expect(result.current.icon('height')).toBe('height');
    act(() => result.current.retry());
  });
});
