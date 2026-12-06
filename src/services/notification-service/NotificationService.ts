// Notifications (G5-C3's commands, G5-C4's client): the bell's server items, read state, the parent's four settings,
// and the anonymous unsubscribe link. Typed from the generated schema (src/api/types.ts). Every call rejects with a
// NotificationError, never an axios error, so callers read only the kind.
import { isAxiosError } from 'axios';

import { command } from '../../api/client';
import { readApiError } from '../../api/errors';
import type {
  GetNotificationsResponse, MarkNotificationsReadRequest, NotificationDto, NotificationPreferencesDto,
  UnsubscribeEmailRequest, UnsubscribeEmailResponse, UpdateNotificationPreferencesRequest,
} from '../../api/types';

/** The settings' categories (G5-C3 `NotificationCategory`). */
export type NotificationCategory = 'combineDay' | 'measureAgain';
export type NotificationChannel = 'inApp' | 'email';

/** The four switches (p02 option A: in app / email × Combine Day / Time to measure again). */
export type NotificationPreferences = Record<NotificationCategory, Record<NotificationChannel, boolean>>;

/** The server's defaults (no settings row yet): "In app: all · Email: Combine Day". */
export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  combineDay: { inApp: true, email: true },
  measureAgain: { inApp: true, email: false },
};

/** One server item, as GetNotifications answers it (no names: the client has them in AthleteStore). */
export interface ServerNotification {
  /** The row id. */
  id: string;
  /** The DedupKey: stable, ids and dates only. G1's item id; MarkNotificationsRead takes it. */
  key: string;
  /** CombineDayRequested … MeasureAgain. */
  type: string;
  /** The same in G1's NotificationKind spelling ('combineDayRequested', 'measureAgain', …). */
  kind: string;
  /** 'CombineDay' or 'MeasureAgain'. */
  category: string;
  athleteId: string;
  /** ISO date-time (UTC). */
  createdAt: string;
  read: boolean;
  /** Strings only: requestId, ticketId, scheduledOn, startTime, placeName, … ; lastMeasuredOn and dueOn. */
  data: Record<string, string>;
}

export type NotificationErrorKind =
  | 'linkInvalid' // 400 UnsubscribeLinkInvalid: tampered, expired (180 days) or the account is gone
  | 'invalid' // any other 400
  | 'unauthorized' // 401, 403
  | 'rateLimited' // 429
  | 'offline' // no answer
  | 'server'; // 5xx

export interface NotificationError extends Error {
  kind: NotificationErrorKind;
  code?: string;
}

function notificationError(kind: NotificationErrorKind, code?: string): NotificationError {
  const error = new Error(`Notification call failed: ${kind}${code ? ` (${code})` : ''}`) as NotificationError;
  error.name = 'NotificationError';
  error.kind = kind;
  if (code) error.code = code;
  return error;
}

export function isNotificationError(error: unknown): error is NotificationError {
  return error instanceof Error && error.name === 'NotificationError' && typeof (error as NotificationError).kind === 'string';
}

/** Any failure of a notification call → NotificationError. */
export function toNotificationError(error: unknown): NotificationError {
  if (isNotificationError(error)) return error;
  if (!isAxiosError(error)) return notificationError('server');
  if (!error.response) return notificationError('offline');
  const { status, code } = readApiError(error);
  if (status === 408) return notificationError('offline', code);
  if (status === 401 || status === 403) return notificationError('unauthorized', code);
  if (status === 429) return notificationError('rateLimited', code);
  if (status === 400) return notificationError(code === 'UnsubscribeLinkInvalid' ? 'linkInvalid' : 'invalid', code);
  return notificationError('server', code);
}

async function call<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    throw toNotificationError(error);
  }
}

const toItem = (dto: NotificationDto): ServerNotification => ({
  id: dto.id,
  key: dto.key ?? dto.id,
  type: dto.type ?? '',
  kind: dto.kind ?? '',
  category: dto.category ?? '',
  athleteId: dto.athleteId,
  createdAt: dto.createdAt,
  read: dto.read,
  data: Object.fromEntries(Object.entries(dto.data ?? {}).filter(([, v]) => typeof v === 'string')),
});

const toPreferences = (dto: NotificationPreferencesDto): NotificationPreferences => ({
  combineDay: { ...DEFAULT_NOTIFICATION_PREFERENCES.combineDay, ...(dto.combineDay ?? {}) },
  measureAgain: { ...DEFAULT_NOTIFICATION_PREFERENCES.measureAgain, ...(dto.measureAgain ?? {}) },
});

/** The category whose email an unsubscribe link turned off (null: a category this client doesn't know). */
export type UnsubscribedCategory = NotificationCategory | null;

export const notificationService = {
  /** Newest first, the last 90 days, at most 50; categories whose in-app switch is off are left out. */
  getNotifications: (): Promise<ServerNotification[]> =>
    call(async () => ((await command<GetNotificationsResponse>('notifications/getNotifications', {})).items ?? []).map(toItem)),

  /** By key (G1's item ids). An empty list marks every item shown in the app ("Mark all read"). 204. */
  markRead: (keys: string[]): Promise<void> =>
    call(async () => { await command('notifications/markNotificationsRead', { ids: [], keys } satisfies MarkNotificationsReadRequest); }),

  getPreferences: (): Promise<NotificationPreferences> =>
    call(async () => toPreferences(await command<NotificationPreferencesDto>('notifications/getNotificationPreferences', {}))),

  /** Sends only the switch that changed; answers all four. */
  updatePreference: (category: NotificationCategory, channel: NotificationChannel, value: boolean): Promise<NotificationPreferences> =>
    call(async () => toPreferences(await command<NotificationPreferencesDto>('notifications/updateNotificationPreferences',
      { [category]: { [channel]: value } } satisfies UpdateNotificationPreferencesRequest))),

  /** Anonymous. Answers the category whose email is now off. Rejects 'linkInvalid' for a bad or expired token. */
  unsubscribe: (token: string): Promise<UnsubscribedCategory> =>
    call(async () => {
      const response = await command<UnsubscribeEmailResponse>('notifications/unsubscribeEmail', { token } satisfies UnsubscribeEmailRequest);
      if (response.category === 'CombineDay') return 'combineDay';
      return response.category === 'MeasureAgain' ? 'measureAgain' : null;
    }),
};
