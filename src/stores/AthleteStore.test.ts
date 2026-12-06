import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resetClock, setClock } from '../domain/clock';
import { bodiesFor, type CommandHandler, httpError, mockCommands, networkError } from '../test/apiMock';
import { athleteDto, athletesResponse, ava, evaluationResponse, leo, mia, valuesResponse } from '../test/athleteFixtures';

import { selectionStorageKey, useAthleteStore } from './AthleteStore';

const store = () => useAthleteStore.getState();

const api = (overrides: Record<string, CommandHandler> = {}) => mockCommands({
  'athletes/getAthletes': () => athletesResponse(),
  'athletes/getAthleteValues': (b) => valuesResponse(b.athleteId as string),
  'athletes/evaluateAthlete': (b) => evaluationResponse(b.athleteId as string),
  'athletes/saveAthleteValues': (b) => valuesResponse(b.athleteId as string, [
    { measure: 'weight', value: '39', notation: null, measuredOn: '2026-12-05', source: 'Home' },
  ]),
  ...overrides,
});

async function signIn(parentUserId: string | null = 'parent-a') {
  store().startSession({ parentUserId, active: true });
  await store().loadAthletes();
}

beforeEach(() => {
  localStorage.clear();
  store().reset();
  setClock(() => new Date(2026, 11, 5, 12));
});

afterEach(() => resetClock());

describe('AthleteStore: the list', () => {
  it('loads the athletes in family order (createdAt, then id) with the re-measure interval', async () => {
    api({ 'athletes/getAthletes': () => athletesResponse([ava, mia, leo], 120) });
    await signIn();
    expect(store().status).toBe('ready');
    expect(store().athletes.map((a) => a.name)).toEqual(['Leo', 'Mia', 'Ava']);
    expect(store().remeasureAfterDays).toBe(120);
  });

  it('a failed GetAthletes is an error state, never an empty list; retry loads it', async () => {
    let fail = true;
    api({ 'athletes/getAthletes': () => { if (fail) throw networkError(); return athletesResponse(); } });
    store().startSession({ parentUserId: 'parent-a', active: true });
    await expect(store().loadAthletes()).rejects.toMatchObject({ kind: 'offline' });
    expect(store().status).toBe('error');
    expect(store().error?.kind).toBe('offline');
    fail = false;
    await store().loadAthletes();
    expect(store().status).toBe('ready');
    expect(store().athletes).toHaveLength(3);
  });

  it('a parent with no athletes is ready with an empty list and no selection', async () => {
    api({ 'athletes/getAthletes': () => athletesResponse([]) });
    await signIn();
    expect(store().status).toBe('ready');
    expect(store().athletes).toEqual([]);
    expect(store().selectedAthleteId).toBeNull();
  });

  it('signing out (or another parent) drops the state and ignores late answers', async () => {
    let answer: (v: unknown) => void = () => undefined;
    api({ 'athletes/getAthletes': () => new Promise((resolve) => { answer = resolve; }) });
    store().startSession({ parentUserId: 'parent-a', active: true });
    expect(store().status).toBe('loading');
    store().startSession({ parentUserId: null, active: false });
    answer(athletesResponse());
    await Promise.resolve();
    expect(store().athletes).toEqual([]);
    expect(store().sessionKey).toBeNull();
  });
});

describe('AthleteStore: selection', () => {
  it('falls back to the first athlete in family order when nothing is stored', async () => {
    api();
    await signIn();
    expect(store().selectedAthleteId).toBe('leo-id');
    expect(localStorage.getItem(selectionStorageKey('parent-a'))).toBe('leo-id');
  });

  it('remembers the selection per parent in localStorage', async () => {
    api();
    localStorage.setItem(selectionStorageKey('parent-a'), 'mia-id');
    localStorage.setItem(selectionStorageKey('parent-b'), 'ava-id');
    await signIn('parent-a');
    expect(store().selectedAthleteId).toBe('mia-id');
    store().selectAthlete('ava-id', 'tab');
    expect(localStorage.getItem(selectionStorageKey('parent-a'))).toBe('ava-id');

    store().startSession({ parentUserId: null, active: false });
    await signIn('parent-b');
    expect(store().selectedAthleteId).toBe('ava-id');
    store().selectAthlete('leo-id', 'tab');
    expect(localStorage.getItem(selectionStorageKey('parent-b'))).toBe('leo-id');
    expect(localStorage.getItem(selectionStorageKey('parent-a'))).toBe('ava-id');
  });

  it('a stored athlete that was deleted falls back to the first', async () => {
    api();
    localStorage.setItem(selectionStorageKey('parent-a'), 'gone-id');
    await signIn();
    expect(store().selectedAthleteId).toBe('leo-id');
  });

  it('without a userId (before B2 serves it) nothing is stored', async () => {
    api();
    await signIn(null);
    expect(store().selectedAthleteId).toBe('leo-id');
    expect(Object.keys(localStorage)).toEqual([]);
  });

  it('selectAthlete(id, source) records lastSwitch for the shell', async () => {
    api();
    await signIn();
    expect(store().lastSwitch).toBeNull();
    expect(store().selectAthlete('mia-id', 'avatar')).toBe(true);
    expect(store().selectedAthleteId).toBe('mia-id');
    expect(store().lastSwitch).toEqual({
      source: 'avatar', at: new Date(2026, 11, 5, 12).getTime(), athleteId: 'mia-id', previousAthleteId: 'leo-id', changed: true,
    });
    store().selectAthlete('mia-id', 'link');
    expect(store().lastSwitch).toMatchObject({ source: 'link', athleteId: 'mia-id', changed: false });
    for (const source of ['tab', 'notification'] as const) {
      store().selectAthlete('ava-id', source);
      expect(store().lastSwitch?.source).toBe(source);
    }
  });

  it('an unknown id is ignored: selection and lastSwitch unchanged', async () => {
    api();
    await signIn();
    expect(store().selectAthlete('someone-else', 'link')).toBe(false);
    expect(store().selectedAthleteId).toBe('leo-id');
    expect(store().lastSwitch).toBeNull();
  });
});

describe('AthleteStore: values, results and saving', () => {
  it('caches values and results per athlete in memory', async () => {
    const spy = api();
    await signIn();
    await Promise.all([store().ensureValues('mia-id'), store().ensureResults('mia-id')]);
    await Promise.all([store().ensureValues('mia-id'), store().ensureResults('mia-id')]);
    expect(bodiesFor(spy, 'athletes/getAthleteValues')).toHaveLength(1);
    expect(bodiesFor(spy, 'athletes/evaluateAthlete')).toHaveLength(1);
    expect(store().values['mia-id'].data?.height.value).toBe('148');
    expect(store().results['mia-id'].data?.sharpness).toBe(61);
  });

  it('save resolves { latest, results } and refetches the evaluation and GetAthletes', async () => {
    let sharpness = 61;
    const spy = api({ 'athletes/evaluateAthlete': (b) => evaluationResponse(b.athleteId as string, sharpness) });
    await signIn();
    await store().ensureResults('mia-id');
    sharpness = 67;
    const outcome = await store().saveValues('mia-id', [{ measure: 'weight', value: '39', measuredOn: '2026-12-05' }]);
    expect(outcome.latest.weight).toMatchObject({ value: '39', measuredOn: '2026-12-05', source: 'Home' });
    expect(outcome.results.sharpness).toBe(67);
    expect(store().values['mia-id'].data?.weight.value).toBe('39');
    expect(store().results['mia-id'].data?.sharpness).toBe(67);
    expect(bodiesFor(spy, 'athletes/evaluateAthlete')).toHaveLength(2);
    expect(bodiesFor(spy, 'athletes/getAthletes')).toHaveLength(2);
  });

  it.each([
    ['no response', () => networkError(), 'offline'],
    ['401', () => httpError(401), 'unauthorized'],
    ['429', () => httpError(429, {}, { 'retry-after': '20' }), 'rateLimited'],
    ['400', () => httpError(400, { errorCode: 'FacilityMeasure' }), 'invalid'],
    ['404', () => httpError(404), 'notFound'],
    ['500', () => httpError(500), 'server'],
  ])('save rejects on %s with kind %s, and never queues', async (_n, error, kind) => {
    const spy = api({ 'athletes/saveAthleteValues': () => { throw error(); } });
    await signIn();
    await expect(store().saveValues('mia-id', [{ measure: 'height', value: '149', measuredOn: '2026-12-05' }]))
      .rejects.toMatchObject({ kind });
    expect(bodiesFor(spy, 'athletes/saveAthleteValues')).toHaveLength(1);
    expect(Object.keys(localStorage).filter((k) => k.includes('pending'))).toEqual([]);
  });

  it('a stored save whose re-evaluation fails resolves with the last results', async () => {
    let failEval = false;
    api({ 'athletes/evaluateAthlete': (b) => { if (failEval) throw httpError(500); return evaluationResponse(b.athleteId as string); } });
    await signIn();
    await store().ensureResults('mia-id');
    failEval = true;
    const outcome = await store().saveValues('mia-id', [{ measure: 'weight', value: '39', measuredOn: '2026-12-05' }]);
    expect(outcome.results.sharpness).toBe(61);
    expect(store().results['mia-id'].error?.kind).toBe('server');
  });

  it('saving for an athlete that is not the parent\'s rejects notFound without a request', async () => {
    const spy = api();
    await signIn();
    await expect(store().saveValues('other-id', [])).rejects.toMatchObject({ kind: 'notFound' });
    expect(bodiesFor(spy, 'athletes/saveAthleteValues')).toHaveLength(0);
  });

  it('loadHistory asks GetAthleteValues with includeHistory', async () => {
    const spy = api({
      'athletes/getAthleteValues': () => ({
        latest: [],
        history: [{ measure: 'height', value: '131.9', notation: null, measuredOn: '2026-02-07', source: 'Home', createdAt: '2026-02-07T18:00:00Z' }],
      }),
    });
    await signIn();
    const rows = await store().loadHistory('ava-id');
    expect(rows).toEqual([{ measure: 'height', value: '131.9', notation: null, measuredOn: '2026-02-07', source: 'Home', createdAt: '2026-02-07T18:00:00Z' }]);
    expect(bodiesFor(spy, 'athletes/getAthleteValues')[0]).toEqual({ athleteId: 'ava-id', includeHistory: true });
  });
});

describe('AthleteStore: add, edit, delete', () => {
  it('create adds the athlete in family order', async () => {
    api({ 'athletes/createAthlete': (b) => ({ ...b, id: 'noah-id', consentGivenAt: '2026-12-05T12:00:00Z', createdAt: '2026-12-05T12:00:00Z' }) });
    await signIn();
    const noah = await store().createAthlete({ name: 'Noah', birthYear: 2020, birthMonth: 3, gender: 'Male', colour: 'teal', plays: [] }, 'placeholder');
    expect(noah.id).toBe('noah-id');
    expect(store().athletes.map((a) => a.name)).toEqual(['Leo', 'Mia', 'Ava', 'Noah']);
  });

  it('a changed birth date or gender drops the cached values and results; a name change keeps them', async () => {
    api({ 'athletes/updateAthlete': (b) => athleteDto(mia, { ...b, id: b.athleteId as string }) });
    await signIn();
    await Promise.all([store().ensureValues('mia-id'), store().ensureResults('mia-id')]);
    const base = { birthYear: 2015, birthMonth: 8, gender: 'Female' as const, colour: 'red' as const, plays: [] };
    await store().updateAthlete('mia-id', { ...base, name: 'Mimi' });
    expect(store().results['mia-id']).toBeDefined();
    expect(store().athletes.find((a) => a.id === 'mia-id')?.name).toBe('Mimi');
    await store().updateAthlete('mia-id', { ...base, name: 'Mimi', birthMonth: 7 });
    expect(store().results['mia-id']).toBeUndefined();
    expect(store().values['mia-id']).toBeUndefined();
  });

  it('deleting the selected athlete selects the first remaining one without a switch', async () => {
    const spy = api({ 'athletes/deleteAthlete': () => '' });
    await signIn();
    store().selectAthlete('leo-id', 'tab');
    const before = store().lastSwitch;
    await store().deleteAthlete('leo-id', { cancelOpenCombineDay: true });
    expect(bodiesFor(spy, 'athletes/deleteAthlete')[0]).toEqual({ athleteId: 'leo-id', cancelOpenCombineDay: true });
    expect(store().athletes.map((a) => a.id)).toEqual(['mia-id', 'ava-id']);
    expect(store().selectedAthleteId).toBe('mia-id');
    expect(store().lastSwitch).toBe(before);
  });

  it('a refused delete (CombineDayOpen) keeps the athlete and passes the code on', async () => {
    api({ 'athletes/deleteAthlete': () => { throw httpError(400, { errorCode: 'CombineDayOpen', errorData: { requestedOn: '2026-12-05' } }); } });
    await signIn();
    await expect(store().deleteAthlete('mia-id')).rejects.toMatchObject({ kind: 'invalid', code: 'CombineDayOpen', data: { requestedOn: '2026-12-05' } });
    expect(store().athletes).toHaveLength(3);
  });
});
