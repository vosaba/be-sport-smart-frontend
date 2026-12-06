// The notifications store (G1-C7; README architect decision 10): one store for the bell and its panel. It loads every
// registered NotificationSource (sources.ts) with one NotificationContext, keeps each source's last items when a load
// fails, and works out the panel's list: grouped by athlete in family order, newest first, with the unread flag.
// Read state: a source with markRead/markAllRead keeps its own (the server, G5-C4); for the others the store keeps
// read ids on the device under bss.notifications.read.<userId> (B3b's UserStore.userId, never the email).
// Other stores may subscribe (useNotificationsStore.subscribe) to see new items (G5-C8 refetches Combine Day).
import { create } from 'zustand';

import type { Athlete } from '../../domain/athlete';

import { DEFAULT_NOTIFICATION_SOURCES } from './sources';
import { itemDay } from './timeLabel';
import type { NotificationContext, NotificationItem, NotificationSource, SourceItem } from './types';

/** idle: not started (signed out, or no parent yet). loading: the first load has not answered. ready: it has. */
export type NotificationsStatus = 'idle' | 'loading' | 'ready';

type SourceState = { items: SourceItem[]; loaded: boolean; failed: boolean };

type State = {
  parentUserId: string | null;
  context: NotificationContext | null;
  sources: readonly NotificationSource[];
  bySource: Record<string, SourceState>;
  /** Read ids of sources without their own read state (device-kept). Oldest first. */
  readIds: string[];
  /** The panel's items: family order, newest first within an athlete. */
  items: NotificationItem[];
  /** Which source each item in `items` came from. */
  sourceOf: Record<string, string>;
  status: NotificationsStatus;
  /** The last load of at least one source failed. Its earlier items stay in `items`. */
  failed: boolean;
};

type Actions = {
  /** Starts, or updates, the store for this parent and context, then loads. Another parent starts from scratch. */
  start: (context: NotificationContext) => void;
  /** Signed out, or not a parent: drops everything and stops the sources' watchers. */
  stop: () => void;
  /** Loads every source again with the current context. */
  refresh: () => Promise<void>;
  /** "Try again": reloads the athlete list first when that is what failed, then every source. */
  retry: () => Promise<void>;
  markRead: (id: string) => void;
  markAllRead: () => void;
  /** Replaces the sources (tests; the default list lives in sources.ts). Loads again when started. */
  setSources: (sources: readonly NotificationSource[]) => void;
};

export type NotificationsStore = State & Actions;

const READ_KEY = 'bss.notifications.read.';
/** Device-kept read ids are capped; the oldest go first. */
export const MAX_READ_IDS = 200;

/** The per-parent localStorage key of the device-kept read ids. G5-C4 hands these over to the server once. */
export const notificationReadStorageKey = (parentUserId: string): string => `${READ_KEY}${parentUserId}`;

function readStoredIds(parentUserId: string): string[] {
  try {
    const raw = localStorage.getItem(notificationReadStorageKey(parentUserId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeStoredIds(parentUserId: string | null, ids: string[]): void {
  if (!parentUserId) return;
  try {
    localStorage.setItem(notificationReadStorageKey(parentUserId), JSON.stringify(ids));
  } catch {
    // Storage full or blocked: read state lasts for this visit only.
  }
}

/** Items of the athletes still in the family, in family order, newest first, then by id. */
function compose(state: Pick<State, 'context' | 'sources' | 'bySource' | 'readIds'>): Pick<State, 'items' | 'sourceOf' | 'status' | 'failed'> {
  const { context, sources, bySource, readIds } = state;
  if (!context) return { items: [], sourceOf: {}, status: 'idle', failed: false };
  const order = new Map(context.athletes.map((a, i) => [a.id, i]));
  const read = new Set(readIds);
  const sourceOf: Record<string, string> = {};
  const items: NotificationItem[] = [];
  for (const source of sources) {
    const ownsRead = !!source.markRead;
    for (const item of bySource[source.id]?.items ?? []) {
      if (!order.has(item.athleteId) || item.id in sourceOf) continue;
      sourceOf[item.id] = source.id;
      const { read: itemRead, ...rest } = item;
      items.push({ ...rest, unread: ownsRead ? !itemRead : !read.has(item.id) });
    }
  }
  items.sort((a, b) => (order.get(a.athleteId)! - order.get(b.athleteId)!)
    || itemDay(b.date).localeCompare(itemDay(a.date))
    || b.date.localeCompare(a.date)
    || a.id.localeCompare(b.id));
  const states = sources.map((s) => bySource[s.id]);
  const status: NotificationsStatus = states.every((s) => s?.loaded || s?.failed) ? 'ready' : 'loading';
  return { items, sourceOf, status, failed: states.some((s) => s?.failed) };
}

export const selectUnreadCount = (s: NotificationsStore): number => s.items.reduce((n, i) => n + (i.unread ? 1 : 0), 0);

export interface NotificationGroup {
  athlete: Athlete;
  items: NotificationItem[];
}

/** The panel's groups: one per athlete with items, in family order. */
export function groupByAthlete(items: NotificationItem[], athletes: Athlete[]): NotificationGroup[] {
  return athletes
    .map((athlete) => ({ athlete, items: items.filter((i) => i.athleteId === athlete.id) }))
    .filter((g) => g.items.length > 0);
}

// Bumped when the parent changes or the store stops, so late answers for an earlier parent are dropped.
let generation = 0;
// Each load is numbered; a source keeps the newest answer even when an older load answers later.
let loadSeq = 0;
const appliedSeq = new Map<string, number>();
let stopWatchers: (() => void)[] = [];

const emptyState = (sources: readonly NotificationSource[]): Omit<State, 'sources'> & { sources: readonly NotificationSource[] } => ({
  parentUserId: null, context: null, sources, bySource: {}, readIds: [], items: [], sourceOf: {}, status: 'idle', failed: false,
});

export const useNotificationsStore = create<NotificationsStore>()((set, get) => {
  const update = (patch: Partial<State>) => {
    const next = { ...get(), ...patch };
    set({ ...patch, ...compose(next) });
  };

  const endWatchers = () => {
    stopWatchers.forEach((stop) => stop());
    stopWatchers = [];
  };

  const startWatchers = (context: NotificationContext) => {
    endWatchers();
    for (const source of get().sources) {
      if (source.watch) stopWatchers.push(source.watch(() => void get().refresh(), context));
    }
  };

  const sourceById = (id: string) => get().sources.find((s) => s.id === id);

  return {
    ...emptyState(DEFAULT_NOTIFICATION_SOURCES),

    start: (context) => {
      if (context.parentUserId !== get().parentUserId) {
        generation++;
        appliedSeq.clear();
        update({ parentUserId: context.parentUserId, context, bySource: {}, readIds: readStoredIds(context.parentUserId) });
        startWatchers(context);
      } else {
        update({ context });
      }
      void get().refresh();
    },

    stop: () => {
      generation++;
      appliedSeq.clear();
      endWatchers();
      set(emptyState(get().sources));
    },

    refresh: async () => {
      const { context, sources } = get();
      if (!context) return;
      const gen = generation;
      const seq = ++loadSeq;
      await Promise.all(sources.map(async (source) => {
        let result: SourceState;
        try {
          result = { items: await source.load(context), loaded: true, failed: false };
        } catch {
          const previous = get().bySource[source.id];
          result = { items: previous?.items ?? [], loaded: previous?.loaded ?? false, failed: true };
        }
        if (gen !== generation || (appliedSeq.get(source.id) ?? 0) > seq) return;
        appliedSeq.set(source.id, seq);
        update({ bySource: { ...get().bySource, [source.id]: result } });
      }));
    },

    retry: async () => {
      const { context } = get();
      if (context?.athletesStatus === 'error' && context.reloadAthletes) {
        // Success brings a new context through start(), which loads again.
        await context.reloadAthletes().catch(() => undefined);
      }
      await get().refresh();
    },

    markRead: (id) => {
      const { items, sourceOf, context } = get();
      const item = items.find((i) => i.id === id);
      if (!item?.unread || !context) return;
      const source = sourceById(sourceOf[id]);
      if (source?.markRead) {
        const state = get().bySource[source.id];
        update({ bySource: { ...get().bySource, [source.id]: { ...state, items: state.items.map((i) => (i.id === id ? { ...i, read: true } : i)) } } });
        source.markRead([id], context).catch(() => void get().refresh());
        return;
      }
      const readIds = [...get().readIds.filter((r) => r !== id), id].slice(-MAX_READ_IDS);
      writeStoredIds(get().parentUserId, readIds);
      update({ readIds });
    },

    markAllRead: () => {
      const { items, sourceOf, context, sources } = get();
      if (!context) return;
      let readIds = get().readIds;
      let bySource = get().bySource;
      for (const source of sources) {
        const unread = items.filter((i) => i.unread && sourceOf[i.id] === source.id).map((i) => i.id);
        if (unread.length === 0) continue;
        if (source.markRead) {
          const state = bySource[source.id];
          bySource = { ...bySource, [source.id]: { ...state, items: state.items.map((i) => ({ ...i, read: true })) } };
          const call = source.markAllRead ? source.markAllRead(context) : source.markRead(unread, context);
          call.catch(() => void get().refresh());
        } else {
          const marked = new Set(unread);
          readIds = [...readIds.filter((r) => !marked.has(r)), ...unread].slice(-MAX_READ_IDS);
        }
      }
      if (readIds !== get().readIds) writeStoredIds(get().parentUserId, readIds);
      update({ readIds, bySource });
    },

    setSources: (sources) => {
      appliedSeq.clear();
      update({ sources, bySource: {} });
      const { context } = get();
      if (context) {
        startWatchers(context);
        void get().refresh();
      }
    },
  };
});
