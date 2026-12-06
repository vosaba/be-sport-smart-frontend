import type { NotificationChannel, NotificationPreferences } from '../../../services/notification-service/NotificationService';
import type { Translate } from '../../scorecard/translate';

const CATEGORIES = ['combineDay', 'measureAgain'] as const;

/** The phone row's line (design acc_list): "In app: all · Email: Combine Day". */
export function notificationsSummary(preferences: NotificationPreferences | null, t: Translate): string {
  if (!preferences) return '';
  const k = (key: string, options?: Record<string, unknown>) => t(`family.account.rows.${key}`, options);
  const channel = (c: NotificationChannel) => {
    const on = CATEGORIES.filter((category) => preferences[category][c]);
    if (on.length === CATEGORIES.length) return k('notificationsAll');
    if (on.length === 0) return k('notificationsNone');
    return on[0] === 'combineDay' ? k('notificationsCombineDay') : k('notificationsMeasureAgain');
  };
  return k('notificationsSummary', { inApp: channel('inApp'), email: channel('email') });
}
