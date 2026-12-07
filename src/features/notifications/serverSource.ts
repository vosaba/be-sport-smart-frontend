// The server's notifications in G1's panel (G5-C4; README architect decision 10). A NotificationSource like G1's
// measureAgainSource, which it replaces: the server makes the same "time to measure again" items (same ids) and can
// email them, plus the Combine Day moments. Read state lives on the server (MarkNotificationsRead by key).
// - Copy: the static `notifications.*` strings, with the athlete's name and pronouns from AthleteStore (the server
//   sends ids only). Targets carry no names: the athlete is switched by id.
// - Polling: every 60 s while the tab is visible, and on window focus. The store runs it only for a signed-in
//   parent and stops it on sign-out.
// - Hand-over: read ids G1 kept on the device (bss.notifications.read.<parentUserId>) that match server keys are sent
//   to MarkNotificationsRead once; then the device entry is removed.
// - Other stores can hear about new items: onNewNotifications (G5-C8 refetches Combine Day on Combine Day items).
import { isIsoDate, shortDate, weekdayShortDate } from '../../domain/dates';
import { pronounsFor } from '../../domain/pronouns';
import { routes } from '../../routes';
import { notificationService, type ServerNotification } from '../../services/notification-service/NotificationService';

import { AthletesUnavailableError, MEASURE_AGAIN_MEASURE } from './measureAgainSource';
import { notificationReadStorageKey } from './storageKeys';
import type { NotificationContext, NotificationKind, NotificationSource, NotificationTarget, SourceItem } from './types';

export const SERVER_SOURCE_ID = 'server';
/** How often the bell asks the server while the tab is visible. */
export const NOTIFICATIONS_POLL_MS = 60_000;
/** A focus or visibility change right after a load doesn't load again. */
const MIN_REFRESH_GAP_MS = 5_000;

const KINDS: readonly NotificationKind[] = [
  'measureAgain', 'combineDayRequested', 'combineDayConfirmed', 'combineDayMoved', 'combineDayCancelled',
  'combineDayReminder', 'combineDayResultsIn',
];

/** The Combine Day kinds (category CombineDay). */
export const COMBINE_DAY_KINDS: readonly NotificationKind[] = KINDS.filter((k) => k.startsWith('combineDay'));

export const isCombineDayKind = (kind: string): boolean => (COMBINE_DAY_KINDS as readonly string[]).includes(kind);

/** The item's kind: the server's `kind`, else its `type` with a small first letter; null for one this client doesn't know. */
export function kindOf(n: Pick<ServerNotification, 'kind' | 'type'>): NotificationKind | null {
  const candidate = n.kind || (n.type ? n.type.charAt(0).toLowerCase() + n.type.slice(1) : '');
  return (KINDS as readonly string[]).includes(candidate) ? (candidate as NotificationKind) : null;
}

/** Where tapping goes (README decision 10): Combine Day → /combine-day; results → /scorecard; measure again → Height slip. */
export function targetFor(kind: NotificationKind): NotificationTarget {
  if (kind === 'measureAgain') return { path: routes.scorecard, entrySlip: { measure: MEASURE_AGAIN_MEASURE } };
  if (kind === 'combineDayResultsIn') return { path: routes.scorecard };
  return { path: routes.combineDay };
}

const capitalised = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** "10:30" from the ticket's local start ("10:30:00"). */
const clock = (time: string | undefined) => (time && /^\d{1,2}:\d{2}/.test(time) ? time.slice(0, time.indexOf(':') + 3) : time ?? '');

/** The measure-again height date: data.lastMeasuredOn, else the key's date (measure-again:<athleteId>:<date>). */
function lastMeasuredOn(n: ServerNotification): string | null {
  if (isIsoDate(n.data.lastMeasuredOn)) return n.data.lastMeasuredOn;
  const fromKey = n.key.slice(n.key.lastIndexOf(':') + 1);
  return isIsoDate(fromKey) ? fromKey : null;
}

/**
 * One server item as G1's panel item (copy table in G5-C4): title and body in the parent's language, with the
 * athlete's name and pronouns ("their" when the gender is unknown). Null for an athlete not in the family or an
 * unknown kind.
 */
export function serverItem(n: ServerNotification, context: Pick<NotificationContext, 'athletes' | 't'>): SourceItem | null {
  const kind = kindOf(n);
  const athlete = context.athletes.find((a) => a.id === n.athleteId);
  if (!kind || !athlete) return null;
  const { t } = context;
  const pronouns = pronounsFor(athlete.gender);
  const scheduledOn = n.data.scheduledOn;
  const values: Record<string, unknown> = {
    name: athlete.name,
    possessive: pronouns.possessive,
    Possessive: capitalised(pronouns.possessive),
    date: isIsoDate(scheduledOn) ? weekdayShortDate(scheduledOn) : scheduledOn ?? '',
    time: clock(n.data.startTime),
    place: n.data.placeName ?? '',
  };
  let date = n.createdAt;
  if (kind === 'measureAgain') {
    const measuredOn = lastMeasuredOn(n);
    values.date = measuredOn ? shortDate(measuredOn) : '';
    // G1's item date: the day it became due ("Wed"), not when the job ran.
    if (isIsoDate(n.data.dueOn)) date = n.data.dueOn;
  }
  return {
    id: n.key,
    athleteId: n.athleteId,
    kind,
    title: t(`notifications.${kind}.title`, values),
    body: t(`notifications.${kind}.body`, values),
    date,
    read: n.read,
    target: targetFor(kind),
  };
}

// ---------- new items, for other stores ----------

export type NewNotificationsListener = (arrived: ServerNotification[]) => void;

export interface NewNotificationsFilter {
  /** Only these kinds (e.g. COMBINE_DAY_KINDS). */
  kinds?: readonly string[];
}

const listeners = new Set<{ listener: NewNotificationsListener; filter: NewNotificationsFilter }>();
/** The keys the server has shown this parent since the first load of the session (the baseline is not "new"). */
let seen: { parentUserId: string; keys: Set<string> } | null = null;

/**
 * Calls `listener` with the server items that arrived since the last load: keys not seen before for this parent.
 * The first load after sign-in is the baseline and reports nothing. Returns the unsubscribe function.
 * G5-C8: `onNewNotifications(() => combineDay.load(), { kinds: COMBINE_DAY_KINDS })`.
 */
export function onNewNotifications(listener: NewNotificationsListener, filter: NewNotificationsFilter = {}): () => void {
  const entry = { listener, filter };
  listeners.add(entry);
  return () => { listeners.delete(entry); };
}

function announce(parentUserId: string, items: ServerNotification[]): void {
  if (seen?.parentUserId !== parentUserId) {
    seen = { parentUserId, keys: new Set(items.map((i) => i.key)) };
    return;
  }
  const known = seen.keys;
  const arrived = items.filter((i) => !known.has(i.key));
  arrived.forEach((i) => known.add(i.key));
  if (arrived.length === 0) return;
  for (const { listener, filter } of [...listeners]) {
    const own = filter.kinds ? arrived.filter((i) => filter.kinds!.includes(i.kind)) : arrived;
    if (own.length === 0) continue;
    try {
      listener(own);
    } catch {
      // One listener's failure doesn't stop the others or the bell.
    }
  }
}

/** Forgets the baseline (sign-out; tests). */
export function resetServerSource(): void {
  seen = null;
}

// ---------- hand-over of G1's device-kept read ids ----------

function deviceReadIds(parentUserId: string): string[] | null {
  try {
    const raw = localStorage.getItem(notificationReadStorageKey(parentUserId));
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function forgetDeviceReadIds(parentUserId: string): void {
  try {
    localStorage.removeItem(notificationReadStorageKey(parentUserId));
  } catch {
    // Blocked storage: nothing to hand over next time either.
  }
}

/**
 * Sends G1's device-kept read ids that match unread server keys to MarkNotificationsRead, marks them read in `items`,
 * then removes the device entry. When the call fails the entry stays for the next load.
 */
async function handOver(parentUserId: string, items: ServerNotification[]): Promise<ServerNotification[]> {
  if (!parentUserId) return items;
  const local = deviceReadIds(parentUserId);
  if (local === null) return items;
  const wanted = new Set(local);
  const keys = items.filter((i) => !i.read && wanted.has(i.key)).map((i) => i.key);
  if (keys.length > 0) {
    try {
      await notificationService.markRead(keys);
    } catch {
      return items;
    }
  }
  forgetDeviceReadIds(parentUserId);
  const marked = new Set(keys);
  return items.map((i) => (marked.has(i.key) ? { ...i, read: true } : i));
}

// ---------- the source ----------

export const serverSource: NotificationSource = {
  id: SERVER_SOURCE_ID,

  async load(context) {
    // Names and colours come from the athlete list: without it the panel shows "Couldn't load" with Try again.
    if (context.athletesStatus === 'error') throw new AthletesUnavailableError();
    const items = await handOver(context.parentUserId, await notificationService.getNotifications());
    announce(context.parentUserId, items);
    return items.map((n) => serverItem(n, context)).filter((i): i is SourceItem => i !== null);
  },

  markRead: (ids) => notificationService.markRead(ids),

  markAllRead: () => notificationService.markRead([]),

  watch(refresh) {
    let timer: ReturnType<typeof setInterval> | null = null;
    let last = Date.now();
    const visible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
    const tick = () => {
      last = Date.now();
      refresh();
    };
    const schedule = () => {
      if (timer !== null) clearInterval(timer);
      timer = visible() ? setInterval(tick, NOTIFICATIONS_POLL_MS) : null;
    };
    const soon = () => {
      if (Date.now() - last >= MIN_REFRESH_GAP_MS) tick();
    };
    const onVisibility = () => {
      if (visible()) soon();
      schedule();
    };
    const onFocus = () => soon();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    schedule();
    return () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
      // Signed out or another parent: the next first load is a new baseline.
      seen = null;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
    };
  },
};
