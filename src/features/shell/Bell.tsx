import type { ReactNode, Ref } from 'react';

import { VhIcon } from '../../components/vh';
import { useStaticTranslation } from '../../hooks/UseTranslation';

/** What the bell needs from the notifications panel (G1-C7). Without it the shell draws no bell. */
export interface BellNotifications {
  unread: number;
  open: boolean;
  onToggle: () => void;
  /** The bell button, for the desktop panel to anchor to. */
  buttonRef?: Ref<HTMLButtonElement>;
  /** The panel (desktop) or sheet (phone), drawn beside the bell; both render in a portal. */
  panel?: ReactNode;
}

/**
 * The bell: icon button with a red count badge, "Notifications, 2 new". The shell draws it only when the
 * notifications panel (G1-C7) passes `notifications`, so it is never a dead button.
 */
export function Bell({ unread, open, onToggle, buttonRef, panel }: BellNotifications) {
  const { t } = useStaticTranslation();
  const label = unread > 0 ? t('shell.notificationsNew', { count: unread }) : t('shell.notifications');
  return (
    <>
      <button ref={buttonRef} type="button" className="shell-bell" aria-label={label} aria-haspopup="dialog" aria-expanded={open} onClick={onToggle}>
        <VhIcon name="bell" size={22} />
        {unread > 0 && <span className="shell-bell__cnt" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {panel}
    </>
  );
}
