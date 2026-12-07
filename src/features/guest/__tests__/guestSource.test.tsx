import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resetClock, setClock } from '../../../domain/clock';
import { useCurrentAthlete } from '../../../stores/athleteSource';
import { useGuestCardStore } from '../../../stores/GuestCardStore';
import { useSportCatalogStore } from '../../../stores/SportCatalogStore';
import { bodiesFor, httpError, mockCommands } from '../../../test/apiMock';
import { evaluateComputationsHandler, resetGuest } from '../../../test/guestFixtures';
import { setAccount } from '../../../test/sessions';

const MIA = { name: 'Mia', birthYear: 2015, birthMonth: 3, gender: 'Female' } as const;

beforeEach(() => {
  setClock(() => new Date(2026, 11, 5, 12));
  setAccount('guest');
  resetGuest(MIA, true);
  useSportCatalogStore.getState().reset?.();
});
afterEach(() => resetClock());

describe('the guest source: the card on this device, worked out by the stateless evaluation', () => {
  it('sends the profile\'s age and gender with the boxes; the projected height comes back; no athlete command is ever called', async () => {
    useGuestCardStore.getState().setValue('height', '148', '2026-12-01');
    const spy = mockCommands({ 'core/evaluateComputations': evaluateComputationsHandler });
    const { result } = renderHook(() => useCurrentAthlete());
    await waitFor(() => expect(result.current.status).toBe('ready'));

    const bodies = bodiesFor(spy, 'core/evaluateComputations');
    expect(bodies.map((b) => b.type).sort()).toEqual(['Metric', 'Sport']);
    for (const b of bodies) expect(b.measureValues).toEqual({ height: '148', age: '11.5', gender: 'Female' });
    expect(bodies.find((b) => b.type === 'Metric')?.names).toEqual(['height_at_18']);
    expect(result.current).toMatchObject({ kind: 'guest', athleteId: 'guest-card', readOnly: false });
    expect(result.current.results?.metrics.height_at_18).toBe(165);
    expect(result.current.results?.metrics.bmi).toBeNull();
    expect(result.current.results?.sports.length).toBeGreaterThan(0);
    expect(spy.mock.calls.every(([url]) => String(url).startsWith('core/'))).toBe(true);
  });

  it('save writes the stamps to the card, then resolves with the new latest values and results', async () => {
    const spy = mockCommands({ 'core/evaluateComputations': evaluateComputationsHandler });
    const { result } = renderHook(() => useCurrentAthlete());
    await waitFor(() => expect(result.current.status).toBe('ready'));

    let outcome: Awaited<ReturnType<typeof result.current.save>> | undefined;
    await act(async () => { outcome = await result.current.save([{ measure: 'height', value: '150', measuredOn: '2026-12-05' }]); });
    expect(useGuestCardStore.getState().values.height).toEqual({ value: '150', measuredOn: '2026-12-05' });
    expect(outcome?.latest.height).toMatchObject({ value: '150', source: 'Home' });
    expect(outcome?.results.metrics.height_at_18).toBe(165);
    expect(bodiesFor(spy, 'core/evaluateComputations').some((b) => (b.measureValues as Record<string, string>).height === '150')).toBe(true);
    await waitFor(() => expect(result.current.latest.height?.value).toBe('150'));
  });

  it('a metric that can\'t be worked out leaves the sports and no error; the projected height is simply missing', async () => {
    mockCommands({
      'core/evaluateComputations': (b) => { if (b.type === 'Metric') throw httpError(500); return evaluateComputationsHandler(b); },
    });
    const { result } = renderHook(() => useCurrentAthlete());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.results?.metrics.height_at_18).toBeNull();
    expect(result.current.results?.sports.length).toBeGreaterThan(0);
  });

  it('a failed sport evaluation is an error, and a save still lands on the device', async () => {
    mockCommands({ 'core/evaluateComputations': () => { throw httpError(500); } });
    const { result } = renderHook(() => useCurrentAthlete());
    await waitFor(() => expect(result.current.status).toBe('error'));
    await act(async () => { await result.current.save([{ measure: 'weight', value: '39', measuredOn: '2026-12-05' }]); });
    expect(useGuestCardStore.getState().values.weight?.value).toBe('39');
  });

  it('a save with nothing in it is refused', async () => {
    mockCommands({ 'core/evaluateComputations': evaluateComputationsHandler });
    const { result } = renderHook(() => useCurrentAthlete());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await expect(result.current.save([])).rejects.toMatchObject({ kind: 'invalid' });
  });

  it('a birth date the formulas can\'t use is evaluated without age and flagged ageOutOfRange', async () => {
    resetGuest({ name: 'Zed', birthYear: 2022, birthMonth: 1, gender: 'Male' }, true);
    const spy = mockCommands({ 'core/evaluateComputations': evaluateComputationsHandler });
    const { result } = renderHook(() => useCurrentAthlete());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(bodiesFor(spy, 'core/evaluateComputations')[0].measureValues).toEqual({ gender: 'Male' });
    expect(result.current.results?.profileWarnings).toContain('ageOutOfRange');
  });
});
