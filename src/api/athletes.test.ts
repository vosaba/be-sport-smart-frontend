import { describe, expect, it } from 'vitest';

import { bodiesFor, mockCommands } from '../test/apiMock';
import { athleteDto, athletesResponse, evaluationResponse, leo, mia, valuesResponse } from '../test/athleteFixtures';

import { athletesApi, toAthlete, toResults } from './athletes';

describe('athletes API adapters', () => {
  it('GetAthletes maps the list and the interval', async () => {
    mockCommands({ 'athletes/getAthletes': () => athletesResponse([leo], 75) });
    const list = await athletesApi.getAthletes();
    expect(list.remeasureAfterDays).toBe(75);
    expect(list.athletes[0]).toMatchObject({
      id: 'leo-id', name: 'Leo', gender: 'Male', colour: 'blue',
      plays: [{ sport: 'volleyball', position: 'volleyball_setter' }],
      consentVersion: 'placeholder',
      latest: { valuesCount: 8, notationsCount: 2, sharpness: 52, lastHeightOn: '2026-09-12', openCombineDayRequestOn: null },
    });
  });

  it('GetAthletes keeps the server order for athletes created at the same instant (the dev seed)', async () => {
    const at = '2026-12-06T02:13:31.208314Z';
    const same = (a: typeof leo) => ({ ...a, athlete: athleteDto(a, { createdAt: at }) });
    mockCommands({ 'athletes/getAthletes': () => athletesResponse([same(leo), same(mia)]) });
    const { athletes } = await athletesApi.getAthletes();
    expect(athletes.map((a) => a.name)).toEqual(['Leo', 'Mia']);
  });

  it('create and update answer without latest: the previous summary is kept', async () => {
    mockCommands({ 'athletes/updateAthlete': (b) => athleteDto(mia, { ...b, id: b.athleteId as string }) });
    const before = toAthlete(athleteDto(mia), mia.latest);
    const after = await athletesApi.updateAthlete('mia-id', { name: 'Mimi', birthYear: 2015, birthMonth: 8, gender: 'Female', colour: 'red', plays: [] }, before);
    expect(after).toMatchObject({ name: 'Mimi', latest: { sharpness: 61, notationsCount: 2 } });
    expect(toAthlete(athleteDto(mia)).latest).toMatchObject({ sharpness: 0 });
  });

  it('deleteAthlete accepts the 204 empty body', async () => {
    mockCommands({ 'athletes/deleteAthlete': () => '' });
    await expect(athletesApi.deleteAthlete('mia-id', true)).resolves.toBeUndefined();
  });

  it('EvaluateAthlete keeps raw sports, numbers only, and the three metrics', () => {
    const r = toResults(evaluationResponse('mia-id'));
    expect(r.sports).toEqual([
      { name: 'volleyball', result: 1.71 }, { name: 'basketball', result: 3.9 }, { name: 'rowing', result: null },
    ]);
    expect(r.metrics).toEqual({ bmi: 17.3, bmi_at_18: 20.6, height_at_18: 165 });
    expect(r).toMatchObject({ sharpness: 61, profileWarnings: [], rows: [], total: null });
  });

  it('latest values are keyed by measure, Profile values included', async () => {
    mockCommands({ 'athletes/getAthleteValues': (b) => valuesResponse(b.athleteId as string) });
    const latest = await athletesApi.getLatestValues('mia-id');
    expect(latest.age).toEqual({ measure: 'age', value: '11', notation: null, measuredOn: null, source: 'Profile' });
    expect(latest.height.source).toBe('Home');
  });

  it('SaveAthleteValues sends a value or a notation, with the date', async () => {
    const spy = mockCommands({ 'athletes/saveAthleteValues': (b) => valuesResponse(b.athleteId as string) });
    await athletesApi.saveValues('mia-id', [
      { measure: 'height', value: '149', measuredOn: '2026-12-05' },
      { measure: 'jawline', notation: 'NotSure', measuredOn: '2026-12-05' },
    ]);
    expect(bodiesFor(spy, 'athletes/saveAthleteValues')[0]).toEqual({
      athleteId: 'mia-id',
      values: [
        { measure: 'height', value: '149', notation: null, measuredOn: '2026-12-05' },
        { measure: 'jawline', value: null, notation: 'NotSure', measuredOn: '2026-12-05' },
      ],
    });
  });

  it('create sends consentVersion and plays as catalogue keys; update sends no consent', async () => {
    const spy = mockCommands({
      'athletes/createAthlete': (b) => athleteDto(leo, { ...b, id: 'new-id' }),
      'athletes/updateAthlete': (b) => athleteDto(leo, { ...b, id: b.athleteId as string }),
    });
    const input = { name: 'Noah', birthYear: 2020, birthMonth: 3, gender: 'Male' as const, colour: 'teal' as const, plays: [{ sport: 'soccer', position: null }] };
    await athletesApi.createAthlete(input, 'placeholder');
    await athletesApi.updateAthlete('new-id', input);
    expect(bodiesFor(spy, 'athletes/createAthlete')[0]).toEqual({ ...input, plays: [{ sport: 'soccer', position: null }], consentVersion: 'placeholder' });
    expect(bodiesFor(spy, 'athletes/updateAthlete')[0]).toEqual({ athleteId: 'new-id', ...input, plays: [{ sport: 'soccer', position: null }] });
  });

  it('rejects with a SaveError', async () => {
    mockCommands({ 'athletes/getAthletes': () => { throw new Error('x'); } });
    await expect(athletesApi.getAthletes()).rejects.toMatchObject({ kind: 'server' });
  });
});
