import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { toAthlete } from '../../api/athletes';
import type { AthleteDto } from '../../api/types';
import { StaticNamespace } from '../../constants/LocalizationConstants';
import type { Athlete } from '../../domain/athlete';
import { ava, leo, mia } from '../../test/athleteFixtures';
import i18nForTests from '../../test/i18nForTests';

import { measureAgainSource } from './measureAgainSource';
import {
  groupByAthlete, MAX_READ_IDS, notificationReadStorageKey, selectUnreadCount, useNotificationsStore,
} from './notificationsStore';
import type { NotificationContext, NotificationSource, SourceItem } from './types';

const TODAY = new Date(2026, 11, 5, 12);
const t = (key: string, options?: Record<string, unknown>) => i18nForTests.t(key, { ns: StaticNamespace, ...options }) as string;
const athletes: Athlete[] = [leo, mia, ava].map((a) => toAthlete(a.athlete as AthleteDto, a.latest));
const [LEO, MIA, AVA] = athletes;

const ctx = (extra: Partial<NotificationContext> = {}): NotificationContext => ({
  parentUserId: 'parent-a', athletes, athletesStatus: 'ready', remeasureAfterDays: 90, today: TODAY, t, ...extra,
});

const store = () => useNotificationsStore.getState();
const unread = () => selectUnreadCount(store());
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const item = (id: string, athleteId: string, date: string, extra: Partial<SourceItem> = {}): SourceItem => ({
  id, athleteId, kind: 'combineDayRequested', title: id, body: '', date, target: { path: '/combine-day' }, ...extra,
});

/** A stand-in for G5-C4's server source: keeps read state itself. */
function serverLike(items: SourceItem[]) {
  const source = {
    id: 'server',
    load: vi.fn(async () => items),
    markRead: vi.fn(async () => undefined),
    markAllRead: vi.fn(async () => undefined),
  } satisfies NotificationSource;
  return source;
}

// G1's store with G1's client source (device-kept read state). The app registers G5-C4's server source instead
// (sources.ts; serverSource.test.ts); the store's contract is the same.
const G1_SOURCES = [measureAgainSource];

beforeEach(() => {
  localStorage.clear();
  store().stop();
  store().setSources(G1_SOURCES);
});
afterEach(() => {
  store().stop();
  store().setSources(G1_SOURCES);
});

describe('notifications store, with G1\'s measure-again source', () => {
  it('is idle until started; starts loading, then has Ava\'s item and an unread count of 1', async () => {
    expect(store().status).toBe('idle');
    store().start(ctx());
    await settle();
    expect(store().status).toBe('ready');
    expect(store().items.map((i) => [i.id, i.unread])).toEqual([['measure-again:ava-id:2026-09-05', true]]);
    expect(unread()).toBe(1);
  });

  it('Mark all read sets the count to 0, and it survives a reload (read ids per parent on the device)', async () => {
    store().start(ctx());
    await settle();
    store().markAllRead();
    expect(unread()).toBe(0);
    expect(JSON.parse(localStorage.getItem(notificationReadStorageKey('parent-a'))!)).toEqual(['measure-again:ava-id:2026-09-05']);

    // A reload: a fresh start for the same parent reads them back.
    store().stop();
    store().start(ctx());
    await settle();
    expect(store().items).toHaveLength(1);
    expect(unread()).toBe(0);

    // Another parent on the same device has their own read state.
    store().start(ctx({ parentUserId: 'parent-b' }));
    await settle();
    expect(unread()).toBe(1);
  });

  it('marking one item read; a new height date makes a new, unread item', async () => {
    store().start(ctx());
    await settle();
    store().markRead('measure-again:ava-id:2026-09-05');
    expect(unread()).toBe(0);
    const newer = athletes.map((a) => (a.id === AVA.id ? { ...a, latest: { ...a.latest, lastHeightOn: '2026-09-01' } } : a));
    store().start(ctx({ athletes: newer }));
    await settle();
    expect(store().items.map((i) => [i.id, i.unread])).toEqual([['measure-again:ava-id:2026-09-01', true]]);
  });

  it('keeps at most MAX_READ_IDS read ids, dropping the oldest', async () => {
    localStorage.setItem(notificationReadStorageKey('parent-a'), JSON.stringify(Array.from({ length: MAX_READ_IDS }, (_, i) => `old-${i}`)));
    store().start(ctx());
    await settle();
    store().markAllRead();
    const ids = JSON.parse(localStorage.getItem(notificationReadStorageKey('parent-a'))!) as string[];
    expect(ids).toHaveLength(MAX_READ_IDS);
    expect(ids[0]).toBe('old-1');
    expect(ids[ids.length - 1]).toBe('measure-again:ava-id:2026-09-05');
  });

  it('nothing due: ready with no items (the empty state)', async () => {
    store().start(ctx({ remeasureAfterDays: 365 }));
    await settle();
    expect(store().status).toBe('ready');
    expect(store().items).toEqual([]);
    expect(store().failed).toBe(false);
  });

  it('a failed athlete list is a failed load; Try again reloads the list', async () => {
    const reloadAthletes = vi.fn(async () => undefined);
    store().start(ctx({ athletesStatus: 'error', reloadAthletes }));
    await settle();
    expect(store().failed).toBe(true);
    expect(store().status).toBe('ready');
    await store().retry();
    expect(reloadAthletes).toHaveBeenCalledTimes(1);
  });

  it('stop drops everything (signed out)', async () => {
    store().start(ctx());
    await settle();
    store().stop();
    expect(store().items).toEqual([]);
    expect(store().status).toBe('idle');
    expect(store().context).toBeNull();
  });
});

describe('grouping and order', () => {
  it('groups in family order, newest first within an athlete; athletes no longer in the family are left out', async () => {
    const source: NotificationSource = {
      id: 'test',
      load: async () => [
        item('a1', AVA.id, '2026-12-01'),
        item('m-old', MIA.id, '2026-11-20'),
        item('l1', LEO.id, '2026-12-02T08:00:00Z'),
        item('m-new', MIA.id, '2026-12-05'),
        item('gone', 'deleted-id', '2026-12-05'),
      ],
    };
    store().setSources([source]);
    store().start(ctx());
    await settle();
    expect(store().items.map((i) => i.id)).toEqual(['l1', 'm-new', 'm-old', 'a1']);
    expect(groupByAthlete(store().items, athletes).map((g) => [g.athlete.name, g.items.map((i) => i.id)]))
      .toEqual([['Leo', ['l1']], ['Mia', ['m-new', 'm-old']], ['Ava', ['a1']]]);
  });
});

describe('the contract G5-C4 extends: more sources, server read state, watchers', () => {
  it('merges a second source with G1\'s; a failing source keeps its last items and sets `failed`', async () => {
    let fail = false;
    const server: NotificationSource = {
      id: 'server',
      load: async () => {
        if (fail) throw new Error('offline');
        return [item('CombineDayRequested:r1', MIA.id, '2026-12-05')];
      },
    };
    store().setSources([measureAgainSource, server]);
    store().start(ctx());
    await settle();
    expect(store().items.map((i) => i.id)).toEqual(['CombineDayRequested:r1', 'measure-again:ava-id:2026-09-05']);
    fail = true;
    await store().refresh();
    expect(store().failed).toBe(true);
    expect(store().items).toHaveLength(2);
    fail = false;
    await store().refresh();
    expect(store().failed).toBe(false);
  });

  it('a source with markRead keeps read state itself: its `read` flag counts and marking calls it', async () => {
    const server = serverLike([
      item('k1', MIA.id, '2026-12-05', { read: false }),
      item('k2', MIA.id, '2026-12-04', { read: true }),
      item('k3', AVA.id, '2026-12-03', { read: false }),
    ]);
    store().setSources([server]);
    store().start(ctx());
    await settle();
    expect(unread()).toBe(2);
    store().markRead('k1');
    expect(server.markRead).toHaveBeenCalledWith(['k1'], expect.objectContaining({ parentUserId: 'parent-a' }));
    expect(unread()).toBe(1);
    store().markAllRead();
    expect(server.markAllRead).toHaveBeenCalledTimes(1);
    expect(unread()).toBe(0);
    // Nothing of the server's goes into the device-kept ids.
    expect(localStorage.getItem(notificationReadStorageKey('parent-a'))).toBeNull();
  });

  it('a failed mark-read on the server loads again (the server\'s state wins)', async () => {
    const server = serverLike([item('k1', MIA.id, '2026-12-05', { read: false })]);
    server.markRead.mockRejectedValueOnce(new Error('500'));
    store().setSources([server]);
    store().start(ctx());
    await settle();
    expect(server.load).toHaveBeenCalledTimes(1);
    store().markRead('k1');
    await settle();
    expect(server.load).toHaveBeenCalledTimes(2);
    expect(unread()).toBe(1);
  });

  it('a source\'s watcher can refresh the store, and stops on sign-out', async () => {
    let refresh: (() => void) | null = null;
    const stopWatching = vi.fn();
    const load = vi.fn(async () => [] as SourceItem[]);
    const polling: NotificationSource = { id: 'poll', load, watch: (r) => { refresh = r; return stopWatching; } };
    store().setSources([polling]);
    store().start(ctx());
    await settle();
    const calls = load.mock.calls.length;
    refresh!();
    await settle();
    expect(load.mock.calls.length).toBe(calls + 1);
    store().stop();
    expect(stopWatching).toHaveBeenCalled();
  });

  it('an older answer never replaces a newer one', async () => {
    const answers: ((items: SourceItem[]) => void)[] = [];
    const slow: NotificationSource = { id: 'slow', load: () => new Promise((resolve) => answers.push(resolve)) };
    store().setSources([slow]);
    store().start(ctx());
    void store().refresh();
    answers[1]([item('new', MIA.id, '2026-12-05')]);
    await settle();
    answers[0]([item('old', MIA.id, '2026-12-01')]);
    await settle();
    expect(store().items.map((i) => i.id)).toEqual(['new']);
  });
});
