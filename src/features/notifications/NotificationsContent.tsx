import { Trans } from 'react-i18next';
import { Link as RouterLink } from 'react-router-dom';

import { AthleteAvatar, athleteColourStyle, VhIcon, type VhIconName } from '../../components/vh';
import type { Athlete } from '../../domain/athlete';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';

import { groupByAthlete, type NotificationsStatus } from './notificationsStore';
import { NOTIFICATION_SETTINGS_READY } from './sources';
import { itemDay, timeLabel } from './timeLabel';
import type { NotificationItem, NotificationKind } from './types';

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

export interface NotificationsContentProps {
  /** Phone: the full-screen sheet's head (display title, close button) and the short note. */
  phone: boolean;
  titleId: string;
  items: NotificationItem[];
  athletes: Athlete[];
  status: NotificationsStatus;
  failed: boolean;
  today: Date;
  /** One athlete: the settings sentence names "Profile" instead of "Family". */
  oneAthlete: boolean;
  onItem: (item: NotificationItem) => void;
  onMarkAllRead: () => void;
  onRetry: () => void;
  onClose: () => void;
}

function Item({ item, today, onItem }: { item: NotificationItem; today: Date; onItem: (item: NotificationItem) => void }) {
  const { t } = useStaticTranslation();
  return (
    <li>
      <button type="button" className={item.unread ? 'nt-i nt-i--unread' : 'nt-i'} onClick={() => onItem(item)}>
        <span className="nt-i__ic"><VhIcon name={NOTIFICATION_ICONS[item.kind] ?? 'bell'} /></span>
        <span className="nt-i__tx">
          {item.unread && <span className="nt-sr">{t('notifications.new')}</span>}
          <b>{item.title}</b>
          <small>{item.body}</small>
        </span>
        <time dateTime={itemDay(item.date)}>{timeLabel(item.date, today, t('notifications.today'))}</time>
      </button>
    </li>
  );
}

/**
 * What the bell panel (desktop) and the notifications sheet (phone) show: head with "Mark all read", the groups by
 * athlete in family order and in each athlete's colour, the empty, all-read, loading and failed states, and the note.
 */
export function NotificationsContent(props: NotificationsContentProps) {
  const { phone, titleId, items, athletes, status, failed, today, oneAthlete, onItem, onMarkAllRead, onRetry, onClose } = props;
  const { t } = useStaticTranslation();
  const groups = groupByAthlete(items, athletes);
  const unread = items.some((i) => i.unread);
  const loading = status !== 'ready' && items.length === 0;

  return (
    <>
      <div className="nt-h">
        <h2 id={titleId} className="nt-h__t">{t('notifications.title')}</h2>
        <span className="nt-h__act">
          {unread && <button type="button" className="nt-link vh-hit" onClick={onMarkAllRead}>{t('notifications.markAllRead')}</button>}
          {phone && (
            <button type="button" className="vh-iconbtn nt-close" aria-label={t('notifications.close')} onClick={onClose}>
              <VhIcon name="close" />
            </button>
          )}
        </span>
      </div>

      {failed && items.length > 0 && (
        <p className="nt-fail" role="alert">
          <VhIcon name="offline" />
          <span><b>{t('notifications.failedKept.title')}</b> {t('notifications.failedKept.text')}{' '}
            <button type="button" className="nt-link vh-hit" onClick={onRetry}>{t('notifications.failedKept.retry')}</button></span>
        </p>
      )}

      {failed && items.length === 0 ? (
        <div className="nt-empty" role="alert">
          <VhIcon name="offline" size={30} />
          <b>{t('notifications.failed.title')}</b>
          <button type="button" className="nt-link vh-hit" onClick={onRetry}>{t('notifications.failed.retry')}</button>
        </div>
      ) : loading ? (
        <p className="nt-empty nt-empty--loading" role="status">{t('notifications.loading')}</p>
      ) : groups.length === 0 ? (
        <div className="nt-empty">
          <VhIcon name="bell" size={30} />
          <b>{t('notifications.empty.title')}</b>
          <span>{t('notifications.empty.text')}</span>
        </div>
      ) : (
        groups.map(({ athlete, items: own }) => (
          <section key={athlete.id} className="nt-g" style={athleteColourStyle(athlete.colour)} aria-labelledby={`${titleId}-${athlete.id}`}>
            <h3 className="nt-g__h" id={`${titleId}-${athlete.id}`}>
              <AthleteAvatar name={athlete.name} colour={athlete.colour} size="sm" />{athlete.name}
            </h3>
            <ul className="nt-g__l">{own.map((item) => <Item key={item.id} item={item} today={today} onItem={onItem} />)}</ul>
          </section>
        ))
      )}

      {groups.length > 0 && !unread && (
        <p className="nt-all"><VhIcon name="check" />{t('notifications.allRead')}</p>
      )}

      <p className="nt-note">
        {phone ? t('notifications.noteShort') : t('notifications.note')}
        {!phone && NOTIFICATION_SETTINGS_READY && (
          <>
            {' '}
            <Trans t={t} i18nKey="notifications.settings"
              values={{ page: oneAthlete ? t('notifications.settingsProfile') : t('notifications.settingsFamily') }}
              components={{ link: <RouterLink to={`${routes.family}#notifications`} onClick={onClose} /> }} />
          </>
        )}
      </p>
    </>
  );
}
