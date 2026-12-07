import Modal from '@mui/material/Modal';
import { type CSSProperties, useId, useLayoutEffect, useRef, useState } from 'react';

import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';

import { NotificationsContent, type NotificationsContentProps } from './NotificationsContent';

export interface NotificationsSheetProps extends Omit<NotificationsContentProps, 'phone' | 'titleId'> {
  open: boolean;
}

/** Where the shell's phone bars end, so the sheet fills the screen between them (shell B phone state 4). */
function barEdges(): CSSProperties {
  const top = document.querySelector('.shell-mtop')?.getBoundingClientRect().bottom;
  const tabbar = document.querySelector('.shell-tabbar')?.getBoundingClientRect().top;
  return {
    ['--nt-top' as string]: `${Math.max(0, Math.round(top ?? 0))}px`,
    ['--nt-bottom' as string]: `${tabbar === undefined ? 0 : Math.max(0, Math.round(window.innerHeight - tabbar))}px`,
  } as CSSProperties;
}

/**
 * Phone (below 600 px): the notifications full screen between the top bar and the bottom tabs, as the design draws
 * it. A modal dialog: focus stays in, Escape, the close button or a tap outside it (on the bars) closes it, and focus
 * returns to the bell. "Mark all read", the close button and the items have 44 × 44 hit areas.
 */
export function NotificationsSheet({ open, onClose, onMarkAllRead, ...content }: NotificationsSheetProps) {
  const titleId = useId();
  const root = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState<CSSProperties>({});
  useLayoutEffect(() => {
    if (open) setEdges(barEdges());
  }, [open]);

  return (
    <Modal open={open} onClose={onClose} slotProps={{ backdrop: { invisible: true } }}>
      <div ref={root} className="nt-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} style={edges} tabIndex={-1}>
        <VhThemeProvider className="nt nt--phone">
          <NotificationsContent {...content} phone titleId={titleId} onClose={onClose}
            onMarkAllRead={() => { onMarkAllRead(); root.current?.focus(); }} />
        </VhThemeProvider>
      </div>
    </Modal>
  );
}
