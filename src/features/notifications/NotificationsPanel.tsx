import Popover from '@mui/material/Popover';
import { useId, useRef } from 'react';

import { useStaticTranslation } from '../../hooks/UseTranslation';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';

import { NotificationsContent, type NotificationsContentProps } from './NotificationsContent';

export interface NotificationsPanelProps extends Omit<NotificationsContentProps, 'phone' | 'titleId'> {
  open: boolean;
  anchorEl: HTMLElement | null;
}

/**
 * Desktop (600 px and wider): the panel under the bell, right-aligned to it (shell B state 5). A modal popover:
 * focus moves in and stays in, Escape and a click outside close it, and focus returns to the bell.
 */
export function NotificationsPanel({ open, anchorEl, onClose, onMarkAllRead, ...content }: NotificationsPanelProps) {
  const { t } = useStaticTranslation();
  const titleId = useId();
  const root = useRef<HTMLDivElement>(null);
  return (
    <Popover
      open={open && !!anchorEl}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      marginThreshold={12}
      slotProps={{ paper: { className: 'nt-paper', role: 'dialog', 'aria-label': t('notifications.title'), ref: root } as object }}
    >
      <VhThemeProvider className="nt">
        <NotificationsContent {...content} phone={false} titleId={titleId} onClose={onClose}
          // The button goes once everything is read: keep focus in the panel.
          onMarkAllRead={() => { onMarkAllRead(); root.current?.focus(); }} />
      </VhThemeProvider>
    </Popover>
  );
}
