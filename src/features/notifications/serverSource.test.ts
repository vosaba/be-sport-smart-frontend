import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { toAthlete } from '../../api/athletes';
import type { AthleteDto, NotificationDto } from '../../api/types';
import { StaticNamespace } from '../../constants/LocalizationConstants';
import type { Athlete } from '../../domain/athlete';
import { bodiesFor, httpError, mockCommands } from '../../test/apiMock';
import { ava, leo, mia } from '../../test/athleteFixtures';
import i18nForTests from '../../test/i18nForTests';

import { measureAgainSource } from './measureAgainSource';
import { notificationReadStorageKey, selectUnreadCount, useNotificationsStore } from './notificationsStore';
import {
  COMBINE_DAY_KINDS, NOTIFICATIONS_POLL_MS, onNewNotifications, resetServerSource, serverItem, serverSource,
} from './serverSource';
import { DEFAULT_NOTIFICATION_SOURCES } from './sources';
import type { NotificationContext } from './types';

// G5-C4's server source against a mocked API (GetNotifications, MarkNotificationsRead) and a fixed day (5 Dec 2026).
// Fixtures: Leo (male), Mia and Ava (female) of the made-up Parker family; Noor has no gender ("their").

const TODAY = new Date(2026, 11, 5, 12);
const t = (key: string, options?: Record<string, unknown>) => i18nForTests.t(key, { ns: StaticNamespace, ...options }) as string;
const NOOR: Athlete = { ...toAthlete(ava.athlete as AthleteDto, ava.latest), id: 'noor-id', name: 'Noor', gender: 'Unknown' as Athlete['gender'] }; // a gender the pronouns don't know
const athletes: Athlete[] = [...[leo, mia, ava].map((a) => toAthlete(a.athlete as AthleteDto, a.latest)), NOOR];

const ctx = (extra: Partial<NotificationContext> = {}): NotificationContext => ({
  parentUserId: 'parent-a', athletes, athletesStatus: 'ready', remeasureAfterDays: 90, today: TODAY, t, ...extra,
});

const CONFIRMED = { requestId: 'r1', ticketId: 't1', scheduledOn: '2027-03-13', startTime: '10:30:00', timeZoneId: 'America/New_York', placeName: 'Northside Sports Center' };

function dto(type: string, athleteId: string, extra: Partial<NotificationDto> = {}): NotificationDto {
  const kind = type.charAt(0).toLowerCase() + type.slice(1);
  return {
    id: `id-${type}-${athleteId}`, key: `${kind}:${athleteId}`, type, kind, category: type === 'MeasureAgain' ? 'MeasureAgain' : 'CombineDay',
    athleteId, createdAt: '2026-12-05T09:15:00Z', read: false, data: {}, ...extra,
  };
}

const measureAgain = (athleteId = 'ava-id', read = false) => dto('MeasureAgain', athleteId, {
  key: `measure-again:${athleteId}:2026-09-05`, read, createdAt: '2026-12-05T14:00:05Z', data: { lastMeasuredOn: '2026-09-05', dueOn: '2026-12-04' },
});

/** A fake server: its items and read state. */
function fakeServer(items: NotificationDto[]) {
  const state = { items, fail: false };
  const spy = mockCommands({
    'notifications/getNotifications': () => {
      if (state.fail) throw httpError(500);
      return { unreadCount: state.items.filter((i) => !i.read).length, items: state.items };
    },
    'notifications/markNotificationsRead': (b) => {
      const keys = (b.keys as string[]) ?? [];
      state.items = state.items.map((i) => (keys.length === 0 || keys.includes(i.key!) ? { ...i, read: true } : i));
      return undefined;
    },
  });
  return { state, spy, gets: () => bodiesFor(spy, 'notifications/getNotifications').length, marks: () => bodiesFor(spy, 'notifications/markNotificationsRead') };
}

const store = () => useNotificationsStore.getState();
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  localStorage.clear();
  store().stop();
  store().setSources(DEFAULT_NOTIFICATION_SOURCES);
  resetServerSource();
});
afterEach(() => {
  store().stop();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('the copy table: every server type → G1\'s item', () => {
  const item = (n: NotificationDto) => serverItem({ ...n, key: n.key!, type: n.type!, kind: n.kind!, category: n.category!, data: (n.data ?? {}) as Record<string, string> }, ctx());

  it.each([
    ['CombineDayRequested', 'mia-id', {}, 'Combine Day request received', 'We’ll contact you within 2 days.', '/combine-day'],
    ['CombineDayConfirmed', 'mia-id', CONFIRMED, 'Combine Day confirmed', 'Sat 13 Mar, 10:30 · Northside Sports Center', '/combine-day'],
    ['CombineDayMoved', 'leo-id', { ...CONFIRMED, scheduledOn: '2027-03-20', previousScheduledOn: '2027-03-13' }, 'Combine Day moved',
      'New date: Sat 20 Mar, 10:30 · Northside Sports Center', '/combine-day'],
    ['CombineDayCancelled', 'leo-id', { requestId: 'r1', ticketId: 't1', reason: 'CouldNotReach' }, 'Combine Day cancelled', 'You can request it again any time.', '/combine-day'],
    ['CombineDayReminder', 'mia-id', CONFIRMED, 'Combine Day is tomorrow', '10:30 · Northside Sports Center. What to bring is on the ticket.', '/combine-day'],
    ['CombineDayResultsIn', 'leo-id', { requestId: 'r1', ticketId: 't1' }, 'Leo’s results are in', 'Shuttle run, throw and kick are on his card.', '/scorecard'],
    ['CombineDayResultsIn', 'mia-id', { requestId: 'r1', ticketId: 't1' }, 'Mia’s results are in', 'Shuttle run, throw and kick are on her card.', '/scorecard'],
    ['CombineDayResultsIn', 'noor-id', { requestId: 'r1', ticketId: 't1' }, 'Noor’s results are in', 'Shuttle run, throw and kick are on their card.', '/scorecard'],
  ])('%s for %s', (type, athleteId, data, title, body, path) => {
    const result = item(dto(type, athleteId, { data }))!;
    expect(result.title).toBe(title);
    expect(result.body).toBe(body);
    expect(result.date).toBe('2026-12-05T09:15:00Z'); // when it happened
    expect(result.target).toEqual({ path });
    expect(result.athleteId).toBe(athleteId);
    expect(result.id).toBe(`${type.charAt(0).toLowerCase()}${type.slice(1)}:${athleteId}`);
    expect(result.read).toBe(false);
  });

  it('MeasureAgain: G1\'s copy and target (the Height slip on /scorecard); dated the day it became due', () => {
    const result = item(measureAgain())!;
    expect(result).toMatchObject({
      id: 'measure-again:ava-id:2026-09-05', kind: 'measureAgain', title: 'Time to measure Ava again',
      body: 'Her last height is from 5 Sep. Kids grow; the card should too.', date: '2026-12-04',
      target: { path: '/scorecard', entrySlip: { measure: 'height' } },
    });
    expect(item(measureAgain('leo-id'))!.body).toBe('His last height is from 5 Sep. Kids grow; the card should too.');
    expect(item(measureAgain('noor-id'))!.body).toBe('Their last height is from 5 Sep. Kids grow; the card should too.');
    // Without lastMeasuredOn the key's date is the height date; without dueOn the item is dated when it was made.
    expect(item({ ...measureAgain(), data: {} })).toMatchObject({ body: 'Her last height is from 5 Sep. Kids grow; the card should too.', date: '2026-12-05T14:00:05Z' });
  });

  it('no target holds a name (athletes switch by id)', () => {
    const types = ['CombineDayRequested', 'CombineDayConfirmed', 'CombineDayMoved', 'CombineDayCancelled', 'CombineDayReminder', 'CombineDayResultsIn', 'MeasureAgain'];
    for (const type of types) {
      for (const a of athletes) {
        const target = JSON.stringify(item(dto(type, a.id, { data: CONFIRMED }))!.target);
        expect(target).not.toMatch(new RegExp(a.name, 'i'));
        expect(target).not.toContain(a.id);
      }
    }
  });

  it('an athlete no longer in the family, or a type this client doesn\'t know: no item', () => {
    expect(item(dto('CombineDayRequested', 'gone-id'))).toBeNull();
    expect(item(dto('RankingChanged', 'mia-id'))).toBeNull();
    // An older server without `kind`: the type decides.
    expect(item({ ...dto('CombineDayRequested', 'mia-id'), kind: null })!.kind).toBe('combineDayRequested');
  });
});

describe('in the store (G1\'s, the only one)', () => {
  it('G1\'s client source is no longer registered; the server source is', () => {
    expect(DEFAULT_NOTIFICATION_SOURCES).toEqual([serverSource]);
    expect(DEFAULT_NOTIFICATION_SOURCES).not.toContain(measureAgainSource);
    expect(store().sources).toEqual([serverSource]);
  });

  it('only one notifications store holds items: the other store in the feature is the settings store', () => {
    const files = import.meta.glob(['./*.ts', '!./*.test.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const stores = Object.entries(files).filter(([, code]) => /\bcreate<\w+>\(\)/.test(code)).map(([file]) => file).sort();
    expect(stores).toEqual(['./notificationPreferencesStore.ts', './notificationsStore.ts']);
    expect(files['./notificationPreferencesStore.ts']).not.toMatch(/\bitems\??:/); // no items of its own
  });

  it('loads the server items with read state from the server; marking one read sends its key', async () => {
    const server = fakeServer([measureAgain(), dto('CombineDayRequested', 'mia-id')]);
    store().start(ctx());
    await settle();
    expect(store().items.map((i) => [i.athleteId, i.title, i.unread])).toEqual([
      ['mia-id', 'Combine Day request received', true],
      ['ava-id', 'Time to measure Ava again', true],
    ]);
    expect(selectUnreadCount(store())).toBe(2);

    store().markRead('measure-again:ava-id:2026-09-05');
    expect(selectUnreadCount(store())).toBe(1);
    await settle();
    expect(server.marks()).toEqual([{ ids: [], keys: ['measure-again:ava-id:2026-09-05'] }]);
  });

  it('"Mark all read" sends an empty list', async () => {
    const server = fakeServer([measureAgain(), dto('CombineDayRequested', 'mia-id')]);
    store().start(ctx());
    await settle();
    store().markAllRead();
    expect(selectUnreadCount(store())).toBe(0);
    await settle();
    expect(server.marks()).toEqual([{ ids: [], keys: [] }]);
    expect(server.state.items.every((i) => i.read)).toBe(true);
  });

  it('a failed load is G1\'s failed state and keeps the last items; the athlete list failing is one too', async () => {
    const server = fakeServer([measureAgain()]);
    store().start(ctx());
    await settle();
    server.state.fail = true;
    await store().refresh();
    expect(store().failed).toBe(true);
    expect(store().items.map((i) => i.id)).toEqual(['measure-again:ava-id:2026-09-05']);

    store().stop();
    resetServerSource();
    server.state.fail = false;
    store().start(ctx({ athletesStatus: 'error', athletes: [] }));
    await settle();
    expect(store()).toMatchObject({ status: 'ready', failed: true, items: [] });
  });
});

describe('polling', () => {
  function visibility(state: 'visible' | 'hidden') {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    document.dispatchEvent(new Event('visibilitychange'));
  }
  afterEach(() => visibility('visible'));

  it('every 60 s while the tab is visible; paused while hidden; at once when it shows again and on window focus', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const server = fakeServer([]);
    store().start(ctx());
    await vi.waitFor(() => expect(server.gets()).toBe(1));

    await vi.advanceTimersByTimeAsync(NOTIFICATIONS_POLL_MS);
    expect(server.gets()).toBe(2);
    await vi.advanceTimersByTimeAsync(NOTIFICATIONS_POLL_MS);
    expect(server.gets()).toBe(3);

    visibility('hidden');
    await vi.advanceTimersByTimeAsync(NOTIFICATIONS_POLL_MS * 5);
    expect(server.gets()).toBe(3);

    visibility('visible');
    expect(server.gets()).toBe(4);
    await vi.advanceTimersByTimeAsync(NOTIFICATIONS_POLL_MS);
    expect(server.gets()).toBe(5);

    await vi.advanceTimersByTimeAsync(10_000);
    window.dispatchEvent(new Event('focus'));
    expect(server.gets()).toBe(6);
    // A second focus right after doesn't ask again.
    window.dispatchEvent(new Event('focus'));
    expect(server.gets()).toBe(6);
  });

  it('after sign-out (the store stops) nothing more is asked', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const server = fakeServer([]);
    store().start(ctx());
    await vi.waitFor(() => expect(server.gets()).toBe(1));
    store().stop();
    await vi.advanceTimersByTimeAsync(NOTIFICATIONS_POLL_MS * 3);
    window.dispatchEvent(new Event('focus'));
    visibility('visible');
    expect(server.gets()).toBe(1);
  });
});

describe('hand-over of G1\'s device-kept read ids', () => {
  const key = notificationReadStorageKey('parent-a');

  it('a local read id that matches a server key is marked read once; the local entry is gone', async () => {
    localStorage.setItem(key, JSON.stringify(['measure-again:ava-id:2026-09-05', 'measure-again:ava-id:2026-06-01']));
    localStorage.setItem(notificationReadStorageKey('parent-b'), JSON.stringify(['x']));
    const server = fakeServer([measureAgain(), dto('CombineDayRequested', 'mia-id')]);
    store().start(ctx());
    await settle();
    expect(server.marks()).toEqual([{ ids: [], keys: ['measure-again:ava-id:2026-09-05'] }]);
    expect(localStorage.getItem(key)).toBeNull();
    expect(localStorage.getItem(notificationReadStorageKey('parent-b'))).not.toBeNull(); // another parent's stays
    expect(store().items.find((i) => i.athleteId === 'ava-id')!.unread).toBe(false);
    expect(store().items.find((i) => i.athleteId === 'mia-id')!.unread).toBe(true);

    await store().refresh();
    expect(server.marks()).toHaveLength(1);
  });

  it('no match: nothing is sent and the entry is removed; a failed call keeps it for the next load', async () => {
    localStorage.setItem(key, JSON.stringify(['measure-again:ava-id:2026-06-01']));
    const server = fakeServer([measureAgain()]);
    store().start(ctx());
    await settle();
    expect(server.marks()).toEqual([]);
    expect(localStorage.getItem(key)).toBeNull();

    store().stop();
    resetServerSource();
    localStorage.setItem(key, JSON.stringify(['measure-again:ava-id:2026-09-05']));
    server.spy.mockRestore();
    mockCommands({
      'notifications/getNotifications': () => ({ unreadCount: 1, items: [measureAgain()] }),
      'notifications/markNotificationsRead': () => { throw httpError(503); },
    });
    store().start(ctx());
    await settle();
    expect(localStorage.getItem(key)).not.toBeNull();
    expect(store().items[0].unread).toBe(true);
  });
});

describe('onNewNotifications (G5-C8 refetches Combine Day)', () => {
  it('the first load is the baseline; later loads report only new keys, filtered by kind; unsubscribing stops it', async () => {
    const server = fakeServer([dto('CombineDayRequested', 'mia-id')]);
    const all = vi.fn();
    const combineDay = vi.fn();
    const offAll = onNewNotifications(all);
    const offCombineDay = onNewNotifications(combineDay, { kinds: COMBINE_DAY_KINDS });
    store().start(ctx());
    await settle();
    expect(all).not.toHaveBeenCalled();

    server.state.items = [measureAgain(), ...server.state.items];
    await store().refresh();
    expect(all).toHaveBeenCalledTimes(1);
    expect(all.mock.calls[0][0].map((n: { key: string }) => n.key)).toEqual(['measure-again:ava-id:2026-09-05']);
    expect(combineDay).not.toHaveBeenCalled();

    server.state.items = [dto('CombineDayConfirmed', 'mia-id', { data: CONFIRMED }), ...server.state.items];
    await store().refresh();
    expect(combineDay).toHaveBeenCalledTimes(1);
    expect(combineDay.mock.calls[0][0]).toMatchObject([{ type: 'CombineDayConfirmed', athleteId: 'mia-id', data: CONFIRMED }]);

    await store().refresh();
    expect(all).toHaveBeenCalledTimes(2);
    expect(combineDay).toHaveBeenCalledTimes(1);

    offAll();
    offCombineDay();
    server.state.items = [dto('CombineDayCancelled', 'leo-id'), ...server.state.items];
    await store().refresh();
    expect(all).toHaveBeenCalledTimes(2);
    expect(combineDay).toHaveBeenCalledTimes(1);
  });
});
