// Integration: the real API client, AthleteStore and useCurrentAthlete against the local backend with the dev seed
// (`npm run test:integration`; reseeds first). The seed is a made-up .test family: Dana Parker (Leo, Mia, Ava; only
// Ava is due), a second parent with no athletes, and an Admin-only staff account.
import { renderHook, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { athletesApi } from '../../api/athletes';
import { coreApi } from '../../api/core';
import { isSaveError } from '../../api/errors';
import { identityApi } from '../../api/identity';
import { accountKind } from '../../domain/roles';
import { hasSeed, reseed, type SeedIds, signInAs, useSession } from '../../test/realApi';
import { setAccount, startParentSession } from '../../test/sessions';
import { useAthleteStore } from '../AthleteStore';

import { useCurrentAthlete } from '.';

const FOREIGN = '00000000-0000-0000-0000-000000000001';
const DAY_MS = 86_400_000;

/** A day a few days before the server's date (B2 refuses dates too far ahead; the server uses UTC). */
const pastDay = (seedDay: string, daysBefore: number) =>
  new Date(Date.parse(`${seedDay}T00:00:00Z`) - daysBefore * DAY_MS).toISOString().slice(0, 10);

const rejection = async (promise: Promise<unknown>) => {
  const error = await promise.then(() => null, (e: unknown) => e);
  expect(isSaveError(error)).toBe(true);
  return error as { kind: string; code?: string; data?: Record<string, string> };
};

describe.skipIf(!hasSeed())('athletes against the real API (dev seed)', () => {
  let seed: SeedIds;
  const sessions: Partial<Record<'PARENT' | 'NEW_PARENT' | 'STAFF', string>> = {};

  beforeAll(async () => {
    seed = await reseed();
    sessions.PARENT = await signInAs('PARENT');
    sessions.NEW_PARENT = await signInAs('NEW_PARENT');
    sessions.STAFF = await signInAs('STAFF');
  });
  // The saves and the second parent's athlete below change the shared seed; put it back for the next person.
  afterAll(async () => {
    useSession(null);
    await reseed();
  });

  describe('Dana (parent)', () => {
    beforeAll(() => useSession(sessions.PARENT as string));

    it('is a parent with her own user id', async () => {
      const info = await identityApi.getUserInfo();
      expect(info.userId).toBe(seed.parentUserId);
      expect(accountKind(true, info.roles)).toBe('parent');
    });

    it('lists Leo, Mia and Ava in family order with their summaries; only Ava is due', async () => {
      const { athletes, remeasureAfterDays } = await athletesApi.getAthletes();
      expect(athletes.map((a) => a.id)).toEqual([seed.athletes.Leo, seed.athletes.Mia, seed.athletes.Ava]);
      expect(athletes[0]).toMatchObject({ birthYear: 2012, birthMonth: 3, gender: 'Male', colour: 'blue', plays: [{ sport: 'volleyball', position: 'volleyball_setter' }] });
      expect(athletes[1].plays).toEqual([{ sport: 'volleyball', position: null }]);
      const today = Date.parse(`${seed.seedDay}T00:00:00Z`);
      const due = athletes.filter((a) => !a.latest.lastHeightOn || today - Date.parse(a.latest.lastHeightOn) > remeasureAfterDays * DAY_MS);
      expect(due.map((a) => a.id)).toEqual([seed.athletes.Ava]);
      expect(athletes.every((a) => a.latest.valuesCount > 0 && a.latest.notationsCount >= 0)).toBe(true);
    });

    it('useCurrentAthlete shows the selected athlete with profile values and results', async () => {
      setAccount('parent', seed.parentUserId);
      await startParentSession(seed.parentUserId);
      expect(useAthleteStore.getState().status).toBe('ready');
      expect(useAthleteStore.getState().selectAthlete(seed.athletes.Mia, 'link')).toBe(true);
      const { result } = renderHook(() => useCurrentAthlete());
      await waitFor(() => expect(result.current.status).toBe('ready'), { timeout: 10_000 });
      expect(result.current).toMatchObject({ kind: 'signedIn', athleteId: seed.athletes.Mia, readOnly: false, remeasureAfterDays: 90 });
      expect(result.current.latest.age).toMatchObject({ value: '11', source: 'Profile', measuredOn: null });
      expect(result.current.latest.gender).toMatchObject({ value: 'Female', source: 'Profile' });
      expect(result.current.latest.jawline).toMatchObject({ value: null, notation: 'NotSure' });
      const { results } = result.current;
      expect(Object.keys(results?.metrics ?? {}).sort()).toEqual(['bmi', 'bmi_at_18', 'height_at_18']);
      expect(typeof results?.metrics.height_at_18).toBe('number');
      expect(results?.sports.length).toBeGreaterThan(10);
      expect(results?.sports.every((s) => s.result === null || Number.isFinite(s.result))).toBe(true);
    });

    it('save, then refresh and history show the new value', async () => {
      setAccount('parent', seed.parentUserId);
      await startParentSession(seed.parentUserId);
      const day = pastDay(seed.seedDay, 2);
      const outcome = await useAthleteStore.getState().saveValues(seed.athletes.Mia, [
        { measure: 'weight', value: '39', measuredOn: day },
        { measure: 'blood_type', notation: 'DidntTest', measuredOn: day },
      ]);
      expect(outcome.latest.weight).toMatchObject({ value: '39', measuredOn: day, source: 'Home' });
      expect(outcome.latest.blood_type).toMatchObject({ value: null, notation: 'DidntTest' });
      expect(outcome.results.sharpness).toBeGreaterThan(0);

      await useAthleteStore.getState().refreshAthlete(seed.athletes.Mia);
      expect(useAthleteStore.getState().values[seed.athletes.Mia]?.data?.weight).toMatchObject({ value: '39', measuredOn: day });

      const history = await useAthleteStore.getState().loadHistory(seed.athletes.Mia);
      const weights = history.filter((h) => h.measure === 'weight');
      expect(weights.map((h) => h.value)).toEqual(expect.arrayContaining(['38', '39']));
      expect(weights.find((h) => h.value === '39')).toMatchObject({ measuredOn: day, source: 'Home' });
    });

    it('a refused save keeps the code and errorData (facility measure)', async () => {
      const error = await rejection(athletesApi.saveValues(seed.athletes.Mia, [{ measure: 'shuttle_run', value: '9', measuredOn: pastDay(seed.seedDay, 2) }]));
      expect(error).toMatchObject({ kind: 'invalid', code: 'FacilityMeasure', data: { measure: 'shuttle_run' } });
    });

    it('an id that is not hers is notFound (404)', async () => {
      expect(await rejection(athletesApi.evaluate(FOREIGN))).toMatchObject({ kind: 'notFound' });
      expect(await rejection(athletesApi.getLatestValues(FOREIGN))).toMatchObject({ kind: 'notFound' });
    });

    it('reads the measure list with facility measures and points', async () => {
      const measures = await coreApi.getAvailableMeasures();
      const age = measures.find((m) => m.name === 'age');
      expect(age?.options[0]).toBe('8');
      expect(age?.options[age.options.length - 1]).toBe('18');
      expect(measures.some((m) => m.atFacility)).toBe(true);
      expect(measures.reduce((sum, m) => sum + (m.points ?? 0), 0)).toBe(100);
    });
  });

  describe('the second parent', () => {
    beforeAll(() => useSession(sessions.NEW_PARENT as string));

    it('has no athletes', async () => {
      expect((await athletesApi.getAthletes()).athletes).toEqual([]);
    });

    it("Dana's athletes are notFound for her (404), never shown", async () => {
      expect(await rejection(athletesApi.evaluate(seed.athletes.Leo))).toMatchObject({ kind: 'notFound' });
      expect(await rejection(athletesApi.getHistory(seed.athletes.Leo))).toMatchObject({ kind: 'notFound' });
      expect(await rejection(athletesApi.deleteAthlete(seed.athletes.Leo))).toMatchObject({ kind: 'notFound' });
    });

    it('creates, updates and deletes (204) an athlete of her own', async () => {
      const input = { name: 'Sam', birthYear: 2014, birthMonth: 5, gender: 'Male' as const, colour: 'teal' as const, plays: [{ sport: 'soccer', position: null }] };
      const created = await athletesApi.createAthlete(input, 'placeholder');
      expect(created).toMatchObject({ name: 'Sam', consentVersion: 'placeholder', latest: { valuesCount: 0 } });
      const updated = await athletesApi.updateAthlete(created.id, { ...input, birthMonth: 6 }, created);
      expect(updated).toMatchObject({ id: created.id, birthMonth: 6 });
      await expect(athletesApi.deleteAthlete(created.id)).resolves.toBeUndefined();
      expect((await athletesApi.getAthletes()).athletes).toEqual([]);
    });

    it('a 6-year-old is evaluated without age (ageOutOfRange); results that cannot be computed ("NaN") are null', async () => {
      const young = await athletesApi.createAthlete({ name: 'Kit', birthYear: 2020, birthMonth: 3, gender: 'Female', colour: 'purple', plays: [] }, 'placeholder');
      try {
        // The profile age is still shown as the half-year text; only the formulas go without it.
        expect((await athletesApi.getLatestValues(young.id)).age).toMatchObject({ value: '6.5', source: 'Profile' });
        const results = await athletesApi.evaluate(young.id);
        expect(results.profileWarnings).toContain('ageOutOfRange');
        expect(results.sports.every((s) => s.result === null || Number.isFinite(s.result))).toBe(true);
        expect(results.metrics.height_at_18).toBeNull();
      } finally {
        await athletesApi.deleteAthlete(young.id);
      }
    });
  });

  describe('staff (Admin only)', () => {
    beforeAll(() => useSession(sessions.STAFF as string));

    it('is staff, and athlete commands are unauthorized (403)', async () => {
      expect(accountKind(true, (await identityApi.getUserInfo()).roles)).toBe('staff');
      expect(await rejection(athletesApi.getAthletes())).toMatchObject({ kind: 'unauthorized' });
    });

    it('the store never asks for athletes for staff', async () => {
      setAccount('staff', seed.staffUserId);
      useAthleteStore.getState().startSession({ parentUserId: seed.staffUserId, active: false });
      await useAthleteStore.getState().loadAthletes();
      expect(useAthleteStore.getState().athletes).toEqual([]);
      expect(useAthleteStore.getState().status).not.toBe('error');
    });
  });

  describe('signed out', () => {
    beforeAll(() => useSession(null));

    it('athlete commands are unauthorized (401)', async () => {
      expect(await rejection(athletesApi.getAthletes())).toMatchObject({ kind: 'unauthorized' });
    });
  });
});
