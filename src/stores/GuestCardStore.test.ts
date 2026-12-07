import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resetClock, setClock } from '../domain/clock';

import { cleanGuestName, GUEST_CARD_KEY, migrateOldGuestValues, readGuestCard, useGuestCardStore } from './GuestCardStore';

const store = () => useGuestCardStore.getState();

beforeEach(() => {
  setClock(() => new Date(2026, 11, 5, 12));
  localStorage.clear();
  sessionStorage.clear();
  store().clear();
  useGuestCardStore.setState({ welcomeSeen: false, createdAt: null, updatedAt: null });
});
afterEach(() => resetClock());

describe('the guest card on this device', () => {
  it('is kept under bss.guestCard.v1, fields only (no actions), version 1', () => {
    expect(GUEST_CARD_KEY).toBe('bss.guestCard.v1');
    store().setProfile({ name: '  Mia ', birthYear: 2015, birthMonth: 3, gender: 'Female' });
    store().setValue('height', '148', '2026-12-01');
    const saved = JSON.parse(localStorage.getItem('bss.guestCard.v1') as string) as { state: Record<string, unknown>; version: number };
    expect(saved.version).toBe(1);
    expect(Object.keys(saved.state).sort()).toEqual([
      'birthMonth', 'birthYear', 'createdAt', 'gender', 'importedAthleteId', 'name', 'updatedAt', 'values', 'version', 'welcomeSeen',
    ]);
    expect(saved.state).toMatchObject({
      name: 'Mia', birthYear: 2015, birthMonth: 3, gender: 'Female', welcomeSeen: true, values: { height: { value: '148', measuredOn: '2026-12-01' } },
    });
  });

  it('names: trimmed, 1 to 40 characters, otherwise none', () => {
    expect(cleanGuestName('  Mia ')).toBe('Mia');
    expect(cleanGuestName('   ')).toBeNull();
    expect(cleanGuestName('x'.repeat(41))).toBeNull();
    expect(cleanGuestName('x'.repeat(40))).toBe('x'.repeat(40));
  });

  it('a blank value removes the box; age and gender are never stored as boxes; notations are kept apart from counts', () => {
    store().setValue('height', '148');
    store().setValue('age', '11');
    store().setValue('gender', 'Female');
    store().setNotation('weight', 'NotSure');
    expect(Object.keys(store().values).sort()).toEqual(['height', 'weight']);
    expect(store().filledCount()).toBe(1);
    store().setValue('height', '   ');
    expect(store().values.height).toBeUndefined();
    expect(store().values.height).toBeUndefined();
  });

  it('applyStamps writes values and notations the way a slip sends them', () => {
    store().applyStamps([
      { measure: 'height', value: '150', measuredOn: '2026-12-02' },
      { measure: 'weight', notation: 'NotSure', measuredOn: '2026-12-02' },
    ]);
    expect(store().values.height).toEqual({ value: '150', measuredOn: '2026-12-02' });
    expect(store().values.weight).toEqual({ notation: 'NotSure', measuredOn: '2026-12-02' });
  });

  it('clear empties the card, keeps the welcome answered, returns what was there; restore puts it back', () => {
    store().setProfile({ name: 'Mia', birthYear: 2015, birthMonth: 3, gender: 'Female' });
    store().setValue('height', '148');
    const before = store().clear();
    expect(before).toMatchObject({ name: 'Mia', values: { height: { value: '148' } } });
    expect(readGuestCard()).toMatchObject({ name: null, birthYear: null, gender: null, values: {}, welcomeSeen: true });
    expect(store().hasCard()).toBe(false);
    store().restore(before);
    expect(readGuestCard()).toEqual(before);
    expect(store().hasCard()).toBe(true);
  });

  it('skipping marks the welcome seen without a profile; asking again clears that', () => {
    store().skipWelcome();
    expect(store().welcomeSeen).toBe(true);
    expect(store().hasCard()).toBe(false);
    store().askWelcomeAgain();
    expect(store().welcomeSeen).toBe(false);
  });
});

describe('the move from the old guest path (sessionStorage measure-values-store)', () => {
  const old = (list: { name: string; value: string }[]) =>
    sessionStorage.setItem('measure-values-store', JSON.stringify({ state: { measureValues: list } }));

  it('copies home values with today\'s date, moves gender to the profile, drops age and coach measures, removes the old key', () => {
    old([
      { name: 'height', value: '140' }, { name: 'age', value: '11' }, { name: 'gender', value: 'Female' },
      { name: 'shuttle_run', value: '9' }, { name: 'weight', value: ' ' },
    ]);
    migrateOldGuestValues();
    expect(store().values).toEqual({ height: { value: '140', measuredOn: '2026-12-05' } });
    expect(store().gender).toBe('Female');
    expect(store().birthYear).toBeNull();
    expect(sessionStorage.getItem('measure-values-store')).toBeNull();
  });

  it('does nothing to an existing card but still removes the old key', () => {
    store().setProfile({ name: 'Mia', birthYear: 2015, birthMonth: 3, gender: 'Female' });
    old([{ name: 'height', value: '140' }]);
    migrateOldGuestValues();
    expect(store().values).toEqual({});
    expect(sessionStorage.getItem('measure-values-store')).toBeNull();
  });

  it('an unreadable old store is dropped', () => {
    sessionStorage.setItem('measure-values-store', '{nope');
    migrateOldGuestValues();
    expect(store().hasCard()).toBe(false);
    expect(sessionStorage.getItem('measure-values-store')).toBeNull();
  });
});
