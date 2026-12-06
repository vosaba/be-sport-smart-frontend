import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { saveError } from '../../api/errors';
import type { SaveErrorKind, StampInput } from '../../domain/athlete';
import { resetClock, setClock } from '../../domain/clock';
import { useAthleteStore } from '../../stores/AthleteStore';
import { bodiesFor, httpError, mockCommands, networkError, type CommandHandler } from '../../test/apiMock';
import { athletesResponse, evaluationResponse, valuesResponse } from '../../test/athleteFixtures';
import { setAccount, startParentSession } from '../../test/sessions';

import { resetEntrySlip, useEntrySlipStore } from './entrySlipStore';
import {
  bindPendingStamps, clearPendingStamps, flushPendingStamps, pendingStorageKey, queuePolicy, queueStamp, RATE_LIMIT_BACKOFF_MS,
  rateLimitDelay, resetPendingStamps, setDropNotice, usePendingStampsStore,
} from './pendingStampsStore';

// G1-C6: the offline queue, against the real signed-in save path (AthleteStore.saveValues) with a mocked API, so B3b's
// HTTP → SaveError mapping runs. Fixed clock.

const TODAY = '2026-12-05';
const height = (value: string, measuredOn = TODAY): StampInput => ({ measure: 'height', value, measuredOn });
const weight = (value: string, measuredOn = TODAY): StampInput => ({ measure: 'weight', value, measuredOn });
const items = () => usePendingStampsStore.getState().items;
const kind = () => usePendingStampsStore.getState().kind;

async function signedIn(save: CommandHandler) {
  const spy = mockCommands({
    'athletes/getAthletes': () => athletesResponse(),
    'athletes/getAthleteValues': (b) => valuesResponse(b.athleteId as string),
    'athletes/evaluateAthlete': (b) => evaluationResponse(b.athleteId as string),
    'athletes/saveAthleteValues': save,
  });
  setAccount('parent');
  await startParentSession();
  return spy;
}

const saved: CommandHandler = (b) => valuesResponse(b.athleteId as string);

beforeEach(() => {
  localStorage.clear();
  setClock(() => new Date(2026, 11, 5, 12));
  resetPendingStamps();
  bindPendingStamps('parent-a');
});
afterEach(() => {
  vi.useRealTimers();
  resetPendingStamps();
  resetEntrySlip();
  resetClock();
  useAthleteStore.getState().reset();
  vi.restoreAllMocks();
});

describe('what each SaveError kind does', () => {
  it.each([
    ['offline', 'keep'], ['server', 'keep'], ['rateLimited', 'keep'], ['unauthorized', 'keep'],
    ['invalid', 'drop'], ['notFound', 'drop'], ['readOnly', 'never'],
  ] as [SaveErrorKind, string][])('%s → %s', (k, policy) => {
    expect(queuePolicy(k)).toBe(policy);
    expect(queueStamp('mia-id', height('136'), saveError(k))).toBe(policy === 'keep');
    expect(items()).toHaveLength(policy === 'keep' ? 1 : 0);
    expect(kind()).toBe(policy === 'keep' ? k : null);
  });

  it('the same athlete, box and day keeps only the newest; another day or athlete is its own item', () => {
    queueStamp('mia-id', height('150'), saveError('offline'));
    queueStamp('mia-id', height('151'), saveError('offline'));
    queueStamp('mia-id', height('149', '2026-12-01'), saveError('offline'));
    queueStamp('leo-id', height('172'), saveError('offline'));
    expect(items().map((i) => [i.athleteId, i.value, i.measuredOn])).toEqual([
      ['mia-id', '151', TODAY], ['mia-id', '149', '2026-12-01'], ['leo-id', '172', TODAY],
    ]);
  });

  it('a notation is kept as a notation', () => {
    queueStamp('mia-id', { measure: 'face_type', notation: 'NotSure', measuredOn: TODAY }, saveError('offline'));
    expect(items()[0]).toMatchObject({ measure: 'face_type', notation: 'NotSure' });
    expect(items()[0].value).toBeUndefined();
  });
});

describe('kept on this device, per parent', () => {
  it('persists under bss.pendingStamps.<userId> (never the email); a reload brings them back; another parent never sees them', () => {
    queueStamp('mia-id', height('150'), saveError('offline'));
    const stored = localStorage.getItem(pendingStorageKey('parent-a'));
    expect(stored).toContain('"value":"150"');
    expect(Object.keys(localStorage).filter((k) => k.startsWith('bss.pendingStamps'))).toEqual(['bss.pendingStamps.parent-a']);

    // "Reload": nothing in memory, then the same parent again.
    resetPendingStamps();
    expect(items()).toHaveLength(0);
    bindPendingStamps('parent-a');
    expect(items()).toEqual([expect.objectContaining({ athleteId: 'mia-id', measure: 'height', value: '150' })]);
    expect(kind()).toBe('offline');

    bindPendingStamps('parent-b');
    expect(items()).toHaveLength(0);
    queueStamp('ava-id', height('130'), saveError('offline'));
    bindPendingStamps(null);
    expect(items()).toHaveLength(0);
    bindPendingStamps('parent-a');
    expect(items().map((i) => i.value)).toEqual(['150']);
  });

  it('nothing waiting leaves no key; clearPendingStamps (G4-C7 sign out) empties it', () => {
    queueStamp('mia-id', height('150'), saveError('offline'));
    clearPendingStamps();
    expect(items()).toHaveLength(0);
    expect(localStorage.getItem(pendingStorageKey('parent-a'))).toBeNull();
  });
});

describe('flush through the signed-in save path', () => {
  it('one SaveAthleteValues per athlete; saved items go, the bar says saved, the store holds the new values', async () => {
    const spy = await signedIn((b) => valuesResponse(b.athleteId as string, b.athleteId === 'mia-id'
      ? [{ measure: 'weight', value: '39', notation: null, measuredOn: TODAY, source: 'Home' }] : []));
    queueStamp('mia-id', height('150'), saveError('offline'));
    queueStamp('mia-id', weight('39'), saveError('offline'));
    queueStamp('leo-id', height('173'), saveError('offline'));
    await flushPendingStamps();
    expect(bodiesFor(spy, 'athletes/saveAthleteValues')).toEqual([
      { athleteId: 'mia-id', values: [
        { measure: 'height', value: '150', notation: null, measuredOn: TODAY },
        { measure: 'weight', value: '39', notation: null, measuredOn: TODAY },
      ] },
      { athleteId: 'leo-id', values: [{ measure: 'height', value: '173', notation: null, measuredOn: TODAY }] },
    ]);
    expect(items()).toHaveLength(0);
    expect(kind()).toBeNull();
    expect(localStorage.getItem(pendingStorageKey('parent-a'))).toBeNull();
    expect(useAthleteStore.getState().values['mia-id'].data?.weight?.value).toBe('39');
    expect(useEntrySlipStore.getState().saveBar).toMatchObject({ status: 'saved' });
  });

  it('does nothing until GetAthletes has answered for this parent', async () => {
    queueStamp('mia-id', height('150'), saveError('offline'));
    await flushPendingStamps();
    expect(items()).toHaveLength(1);
  });

  it.each([
    ['no response', networkError(), 'offline'],
    ['408', httpError(408), 'offline'],
    ['500', httpError(500), 'server'],
    ['503', httpError(503), 'server'],
    ['401', httpError(401), 'unauthorized'],
    ['403', httpError(403), 'unauthorized'],
  ] as const)('%s: kept, with the count, sorted as %s', async (_label, error, expected) => {
    await signedIn(() => { throw error; });
    queueStamp('mia-id', height('150'), saveError('offline'));
    queueStamp('leo-id', height('173'), saveError('offline'));
    await flushPendingStamps();
    expect(items()).toHaveLength(2);
    expect(kind()).toBe(expected);
  });

  it('429 with Retry-After: kept; retried after retryAfterMs, then saved', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let calls = 0;
    const spy = await signedIn((b) => {
      calls++;
      if (calls === 1) throw httpError(429, {}, { 'retry-after': '2' });
      return saved(b);
    });
    queueStamp('mia-id', height('150'), saveError('offline'));
    await flushPendingStamps();
    expect(kind()).toBe('rateLimited');
    expect(items()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1999);
    expect(bodiesFor(spy, 'athletes/saveAthleteValues')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    await vi.waitFor(() => expect(items()).toHaveLength(0));
    expect(bodiesFor(spy, 'athletes/saveAthleteValues')).toHaveLength(2);
  });

  it('429 without Retry-After: backoff 30 s, 1 min, 2 min, then every 5 min', async () => {
    expect(RATE_LIMIT_BACKOFF_MS).toEqual([30_000, 60_000, 120_000, 300_000]);
    expect([0, 1, 2, 3, 4, 9].map((n) => rateLimitDelay({}, n))).toEqual([30_000, 60_000, 120_000, 300_000, 300_000, 300_000]);
    expect(rateLimitDelay({ retryAfterMs: 5000 }, 3)).toBe(5000);

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const spy = await signedIn(() => { throw httpError(429); });
    queueStamp('mia-id', height('150'), saveError('rateLimited'));
    // The stamp itself was refused with 429: the first retry comes after 30 s.
    await vi.advanceTimersByTimeAsync(29_999);
    expect(bodiesFor(spy, 'athletes/saveAthleteValues')).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(bodiesFor(spy, 'athletes/saveAthleteValues')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(bodiesFor(spy, 'athletes/saveAthleteValues')).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(bodiesFor(spy, 'athletes/saveAthleteValues')).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(300_000);
    expect(bodiesFor(spy, 'athletes/saveAthleteValues')).toHaveLength(4);
    expect(items()).toHaveLength(1);
    expect(kind()).toBe('rateLimited');
  });

  it('400 (invalid): dropped with the notice; in a batch, stamp by stamp, so only the bad one goes', async () => {
    const notice = vi.fn();
    setDropNotice(notice);
    const spy = await signedIn((b) => {
      const values = b.values as { measure: string; value: string }[];
      if (values.some((v) => v.value === '999')) throw httpError(400, { errorCode: 'ValueInvalid' });
      return saved(b);
    });
    queueStamp('mia-id', height('999'), saveError('offline'));
    queueStamp('mia-id', weight('39'), saveError('offline'));
    await flushPendingStamps();
    expect(bodiesFor(spy, 'athletes/saveAthleteValues').map((b) => (b.values as unknown[]).length)).toEqual([2, 1, 1]);
    expect(items()).toHaveLength(0);
    expect(notice).toHaveBeenCalledTimes(1);
    expect(notice.mock.calls[0][0]).toEqual([expect.objectContaining({ measure: 'height', value: '999' })]);
    expect(notice.mock.calls[0][1]).toMatchObject({ kind: 'invalid', code: 'ValueInvalid' });
    setDropNotice(null);
  });

  it('404 (notFound, the athlete is gone): dropped with the notice; the other athlete still saves', async () => {
    const notice = vi.fn();
    setDropNotice(notice);
    await signedIn(saved);
    queueStamp('gone-id', height('150'), saveError('offline'));
    queueStamp('mia-id', height('151'), saveError('offline'));
    await flushPendingStamps();
    expect(items()).toHaveLength(0);
    expect(notice).toHaveBeenCalledWith([expect.objectContaining({ athleteId: 'gone-id' })], expect.objectContaining({ kind: 'notFound' }));
    setDropNotice(null);
  });

  it('a stamp queued while a flush runs is sent by a second pass', async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => { release = resolve; });
    let first = true;
    const spy = await signedIn(async (b) => {
      if (first) { first = false; await held; }
      return saved(b);
    });
    queueStamp('mia-id', height('150'), saveError('offline'));
    const running = flushPendingStamps();
    queueStamp('leo-id', height('173'), saveError('offline'));
    void flushPendingStamps();
    release();
    await running;
    await vi.waitFor(() => expect(items()).toHaveLength(0));
    expect(bodiesFor(spy, 'athletes/saveAthleteValues').map((b) => b.athleteId)).toEqual(['mia-id', 'leo-id']);
  });
});
