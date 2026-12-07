import type { VhIconName } from '../../components/vh';

import type { NotificationKind } from './types';

/** The icon per kind (design: _src/d_shell.py, e_g5.py). The Combine Day kinds are G5's items. */
export const NOTIFICATION_ICONS: Record<NotificationKind, VhIconName> = {
  measureAgain: 'height',
  combineDayRequested: 'ticket',
  combineDayConfirmed: 'ticket',
  combineDayMoved: 'reschedule',
  combineDayCancelled: 'cancel',
  combineDayReminder: 'calendar',
  combineDayResultsIn: 'assessment',
};
