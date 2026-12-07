// The notifications contract (G1-C7; README architect decision 10). The bell panel and its store are G1's. Items come
// from sources: G1 ships measureAgainSource (worked out on the device from GetAthletes); G5-C4 adds serverSource
// (GetNotifications) through the same NotificationSource interface, retires measureAgainSource, and moves read state
// to the server, without changing the panel or the store.
import type { Athlete } from '../../domain/athlete';
import type { AthleteListStatus } from '../../stores/AthleteStore';

/**
 * What a notification is about. The panel picks the icon from the kind (NOTIFICATION_ICONS). G1 makes only
 * 'measureAgain'; the Combine Day kinds are G5-C3's server types, listed here so G5 adds no panel code.
 */
export type NotificationKind =
  | 'measureAgain'
  | 'combineDayRequested'
  | 'combineDayConfirmed'
  | 'combineDayMoved'
  | 'combineDayCancelled'
  | 'combineDayReminder'
  | 'combineDayResultsIn';

/**
 * Where tapping an item goes. `path` is an app route and never holds a name (`/scorecard`, `/combine-day`); the
 * athlete is switched by id (selectAthlete(athleteId, 'notification')), never through the address.
 * With `entrySlip`, the slip for that measure opens on the page (openEntrySlip; "measure again" → height).
 */
export interface NotificationTarget {
  path: string;
  entrySlip?: { measure: string };
}

/** One item in the panel. */
export interface NotificationItem {
  /** Stable across loads. Measure again: `measure-again:<athleteId>:<lastHeightOn>`; server items: their key. */
  id: string;
  athleteId: string;
  kind: NotificationKind;
  /** Display copy, already translated (pronouns from the athlete's gender). */
  title: string;
  body: string;
  /** YYYY-MM-DD (the parent's local day) or an ISO date-time; the panel labels it "Today", "Wed" or "5 Dec". */
  date: string;
  unread: boolean;
  target: NotificationTarget;
}

/**
 * An item as a source gives it. A source that keeps read state itself (the server, G5-C4) sets `read`; for a source
 * without `markRead`, the store keeps read ids on the device (`bss.notifications.read.<userId>`) and `read` is ignored.
 */
export type SourceItem = Omit<NotificationItem, 'unread'> & { read?: boolean };

/** What every source gets to work with. Built by the bell from UserStore and AthleteStore; no names leave it. */
export interface NotificationContext {
  /** UserStore.userId: the per-parent key (never the email). */
  parentUserId: string;
  /** The parent's athletes in family order (GetAthletes). */
  athletes: Athlete[];
  athletesStatus: AthleteListStatus;
  /** GetAthletes.remeasureAfterDays (backend config; no frontend constant). */
  remeasureAfterDays: number;
  /** The parent's local now when the context was built (the app clock, src/domain/clock.ts). */
  today: Date;
  /** Static-namespace translation for the items' copy. */
  t: (key: string, options?: Record<string, unknown>) => string;
  /** Loads GetAthletes again ("Try again" after the athlete list failed). */
  reloadAthletes?: () => Promise<void>;
}

export interface NotificationSource {
  /** Unique among the registered sources ('measureAgain', 'server'). */
  readonly id: string;
  /** This source's items now. Rejecting marks the panel "Couldn't load"; the source's last items stay. */
  load(context: NotificationContext): Promise<SourceItem[]>;
  /** Present when the source keeps read state itself (server: MarkNotificationsRead with these ids). */
  markRead?(ids: string[], context: NotificationContext): Promise<void>;
  /**
   * Optional with markRead ("Mark all read" then sends the unread ids): server, MarkNotificationsRead with an empty
   * list. Ignored without markRead.
   */
  markAllRead?(context: NotificationContext): Promise<void>;
  /**
   * Optional: call `refresh` when the source has news (G5-C4: polling every 60 s while visible, window focus).
   * Returns the stop function; the store calls it on sign-out or when the parent changes.
   */
  watch?(refresh: () => void, context: NotificationContext): () => void;
}
