import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

import { Switch } from '../../../components/vh';
import type {
  NotificationCategory, NotificationChannel, NotificationPreferences,
} from '../../../services/notification-service/NotificationService';
import type { NotificationPreferencesStatus } from '../../notifications/notificationPreferencesStore';
import type { Translate } from '../../scorecard/translate';

import { AccountCard } from './AccountCard';

/** The card's anchor: the bell panel's footer links to /family#notifications. */
export const NOTIFICATIONS_ANCHOR = 'notifications';

const CATEGORIES: readonly NotificationCategory[] = ['combineDay', 'measureAgain'];
const CHANNELS: readonly NotificationChannel[] = ['inApp', 'email'];

export interface NotificationsCardProps {
  /** GetNotificationPreferences (null while loading or after a failed load). */
  preferences: NotificationPreferences | null;
  status: NotificationPreferencesStatus;
  /** The last change was refused and rolled back: "Couldn't save the setting." */
  saveFailed: boolean;
  /** UpdateNotificationPreferences with the one switch that changed. */
  onChange: (category: NotificationCategory, channel: NotificationChannel, value: boolean) => void;
  onRetry: () => void;
  /** Inside the phone's sheet: the content only. */
  bare?: boolean;
  t: Translate;
}

/**
 * Notifications (bell; design Family A .card.acc with table.ntab): in app / email × Combine Day / Time to measure
 * again, four switches, and "No alerts for ranking changes". Hidden until G5-C4 wired it (README decision 9).
 */
export function NotificationsCard({ preferences, status, saveFailed, onChange, onRetry, bare = false, t }: NotificationsCardProps) {
  const k = (key: string, options?: Record<string, unknown>) => t(`family.account.notifications.${key}`, options);
  const { hash } = useLocation();

  // /family#notifications (the panel's footer link): bring the card into view.
  useEffect(() => {
    if (bare || hash !== `#${NOTIFICATIONS_ANCHOR}`) return;
    document.getElementById(NOTIFICATIONS_ANCHOR)?.scrollIntoView?.({ block: 'center' });
  }, [hash, bare]);

  let content;
  if (preferences) {
    content = (
      <table className="acc-ntab">
        <thead>
          <tr>
            <td />
            <th scope="col">{k('inApp')}</th>
            <th scope="col">{k('email')}</th>
          </tr>
        </thead>
        <tbody>
          {CATEGORIES.map((category) => (
            <tr key={category}>
              <th scope="row">{k(category)}<small>{k(`${category}Sub`)}</small></th>
              {CHANNELS.map((channel) => (
                <td key={channel}>
                  <Switch
                    checked={preferences[category][channel]}
                    label={k(channel === 'inApp' ? 'switchInApp' : 'switchEmail', { category: k(category) })}
                    onChange={(value) => onChange(category, channel, value)}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  } else if (status === 'error') {
    content = (
      <p className="acc-err" role="alert">
        {k('loadFailed')}{' '}
        <button type="button" className="acc-link vh-hit" onClick={onRetry}>{k('retry')}</button>
      </p>
    );
  } else {
    content = (
      <div className="acc-skel-wrap" role="status" aria-label={k('loading')}>
        <span className="acc-skel acc-skel--line" />
        <span className="acc-skel acc-skel--line" />
        <span className="acc-skel acc-skel--line" />
      </div>
    );
  }

  return (
    <AccountCard icon="bell" title={k('title')} bare={bare} id={bare ? undefined : NOTIFICATIONS_ANCHOR}>
      {content}
      {saveFailed && <p className="acc-err" role="alert">{k('saveFailed')}</p>}
      <p className="acc-fine">{k('fine')}</p>
    </AccountCard>
  );
}
