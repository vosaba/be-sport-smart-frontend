import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetClock, setClock } from '../../domain/clock';
import { useAthleteStore } from '../../stores/AthleteStore';
import { mockCommands } from '../../test/apiMock';
import { athletesResponse } from '../../test/athleteFixtures';
import { setAccount, startParentSession } from '../../test/sessions';

import { closeEntrySlip, markSaved, markSaveFailed, markSaving, openEntrySlip, resetEntrySlip, stampSlipPath, useEntrySlipStore } from './entrySlipStore';

const RESULTS = { sports: [], metrics: { bmi: null, bmi_at_18: null, height_at_18: null }, sharpness: 1, profileWarnings: [], rows: [], total: null };

beforeEach(() => {
  localStorage.clear();
  setClock(() => new Date(2026, 11, 5, 23, 30));
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  resetEntrySlip();
  resetClock();
  useAthleteStore.getState().reset();
  vi.restoreAllMocks();
});

describe('openEntrySlip', () => {
  it('opens for the athlete and measure, dated the parent’s local today by default', () => {
    void openEntrySlip({ athleteId: 'mia-id', measure: 'height' });
    expect(useEntrySlipStore.getState().open).toMatchObject({ athleteId: 'mia-id', measure: 'height', measuredOn: '2026-12-05', today: '2026-12-05', path: null });
  });

  it('refuses a date after local today, a malformed date and a missing measure: nothing opens, resolves not saved', async () => {
    await expect(openEntrySlip({ athleteId: 'mia-id', measure: 'height', measuredOn: '2026-12-06' })).resolves.toEqual({ saved: false });
    await expect(openEntrySlip({ athleteId: 'mia-id', measure: 'height', measuredOn: '2026-02-30' })).resolves.toEqual({ saved: false });
    await expect(openEntrySlip({ athleteId: 'mia-id', measure: '' })).resolves.toEqual({ saved: false });
    expect(useEntrySlipStore.getState().open).toBeNull();
  });

  it('accepts an earlier date', () => {
    void openEntrySlip({ athleteId: 'mia-id', measure: 'height', measuredOn: '2026-09-05' });
    expect(useEntrySlipStore.getState().open?.measuredOn).toBe('2026-09-05');
  });

  it('closing resolves the promise; another slip replaces the open one, which resolves not saved', async () => {
    const first = openEntrySlip({ athleteId: 'mia-id', measure: 'height' });
    const second = openEntrySlip({ athleteId: 'mia-id', measure: 'weight' });
    await expect(first).resolves.toEqual({ saved: false });
    expect(useEntrySlipStore.getState().open?.measure).toBe('weight');
    closeEntrySlip({ saved: true });
    await expect(second).resolves.toEqual({ saved: true });
    expect(useEntrySlipStore.getState().open).toBeNull();
  });

  it('closing with another slip’s id changes nothing', () => {
    void openEntrySlip({ athleteId: 'mia-id', measure: 'height' });
    const { id } = useEntrySlipStore.getState().open!;
    closeEntrySlip({ saved: false }, { id: id + 100 });
    expect(useEntrySlipStore.getState().open?.id).toBe(id);
    stampSlipPath(id, '/scorecard');
    stampSlipPath(id, '/growth');
    expect(useEntrySlipStore.getState().open?.path).toBe('/scorecard');
  });

  it('switches to another of the parent’s athletes first, as a link ("Now showing"), then opens', async () => {
    mockCommands({ 'athletes/getAthletes': () => athletesResponse() });
    setAccount('parent');
    await startParentSession();
    useAthleteStore.getState().selectAthlete('leo-id', 'tab');
    void openEntrySlip({ athleteId: 'mia-id', measure: 'height' });
    expect(useAthleteStore.getState().selectedAthleteId).toBe('mia-id');
    expect(useAthleteStore.getState().lastSwitch).toMatchObject({ source: 'link', athleteId: 'mia-id', previousAthleteId: 'leo-id' });
    expect(useEntrySlipStore.getState().open?.athleteId).toBe('mia-id');

    // The current athlete: no switch recorded again.
    const before = useAthleteStore.getState().lastSwitch;
    void openEntrySlip({ athleteId: 'mia-id', measure: 'weight' });
    expect(useAthleteStore.getState().lastSwitch).toBe(before);
    // An id that isn't the parent's: no switch (the host closes the slip).
    void openEntrySlip({ athleteId: 'someone-else', measure: 'weight' });
    expect(useAthleteStore.getState().selectedAthleteId).toBe('mia-id');
  });
});

describe('the save bar state', () => {
  it('saving → saved for that athlete; a failed save goes back to what it was', () => {
    markSaving('mia-id');
    expect(useEntrySlipStore.getState().saveBar).toEqual({ athleteId: 'mia-id', status: 'saving' });
    markSaved({ athleteId: 'mia-id', latest: {}, results: RESULTS, base: { latest: {}, results: null } }, 1000);
    expect(useEntrySlipStore.getState().saveBar).toEqual({ athleteId: 'mia-id', status: 'saved', at: 1000 });
    const before = useEntrySlipStore.getState().saveBar;
    markSaving('mia-id');
    markSaveFailed('mia-id', before);
    expect(useEntrySlipStore.getState().saveBar).toBe(before);
  });
});
