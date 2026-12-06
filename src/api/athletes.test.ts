import { describe, expect, it } from 'vitest';

import { bodiesFor, mockCommands } from '../test/apiMock';
import { athletesResponse, evaluationResponse, leo, valuesResponse } from '../test/athleteFixtures';

import { athletesApi, toResults } from './athletes';

describe('athletes API adapters', () => {
  it('GetAthletes maps the list and the interval', async () => {
    mockCommands({ 'athletes/getAthletes': () => athletesResponse([leo], 75) });
    const list = await athletesApi.getAthletes();
    expect(list.remeasureAfterDays).toBe(75);
    expect(list.athletes[0]).toMatchObject({
      id: 'leo-id', name: 'Leo', gender: 'Male', colour: 'blue',
      plays: [{ sport: 'volleyball', position: 'volleyball_setter' }],
      latest: { sharpness: 52, lastHeightOn: '2026-09-12', openCombineDayRequestOn: null },
    });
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
        { measure: 'height', value: '149', measuredOn: '2026-12-05' },
        { measure: 'jawline', notation: 'NotSure', measuredOn: '2026-12-05' },
      ],
    });
  });

  it('create sends consentVersion and plays as catalogue keys; update sends no consent', async () => {
    const spy = mockCommands({
      'athletes/createAthlete': (b) => ({ ...leo, ...b, id: 'new-id' }),
      'athletes/updateAthlete': (b) => ({ ...leo, ...b, id: b.athleteId }),
    });
    const input = { name: 'Noah', birthYear: 2020, birthMonth: 3, gender: 'Male' as const, colour: 'teal' as const, plays: [{ sport: 'soccer', position: null }] };
    await athletesApi.createAthlete(input, 'placeholder');
    await athletesApi.updateAthlete('new-id', input);
    expect(bodiesFor(spy, 'athletes/createAthlete')[0]).toEqual({ ...input, plays: [{ sport: 'soccer' }], consentVersion: 'placeholder' });
    expect(bodiesFor(spy, 'athletes/updateAthlete')[0]).toEqual({ athleteId: 'new-id', ...input, plays: [{ sport: 'soccer' }] });
  });

  it('rejects with a SaveError', async () => {
    mockCommands({ 'athletes/getAthletes': () => { throw new Error('x'); } });
    await expect(athletesApi.getAthletes()).rejects.toMatchObject({ kind: 'server' });
  });
});
