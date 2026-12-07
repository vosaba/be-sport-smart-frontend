import Dialog from '@mui/material/Dialog';
import { type ReactNode, useId } from 'react';

import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';
import { BottomSheet } from '../vh/BottomSheet';
import { VhIcon, type VhIconName } from '../vh/VhIcon';

import './guestDialogs.css';

export interface GuestDialogProps {
  title: string;
  icon: VhIconName;
  /** A bottom sheet on phones, a dialog on desktop. */
  phone: boolean;
  closeLabel: string;
  /** ✕, Escape and a tap outside. */
  onClose: () => void;
  /** The buttons. */
  actions: ReactNode;
  children: ReactNode;
  testId?: string;
}

/**
 * The one frame of the guest's small dialogs (design p12 A, "You need an account" and "Save Mia's card?"): a navy top
 * line, an icon and a title in capitals, a cream body, then the buttons. Dialog on desktop, bottom sheet on phones.
 */
export function GuestDialog({ title, icon, phone, closeLabel, onClose, actions, children, testId }: GuestDialogProps) {
  const titleId = useId();
  const body = <div className="gd-body">{children}</div>;
  const foot = <div className="gd-actions">{actions}</div>;

  if (phone) {
    return (
      <BottomSheet open onClose={onClose} title={title} closeLabel={closeLabel}
        footer={<VhThemeProvider className="gd-scope">{foot}</VhThemeProvider>}>
        <VhThemeProvider className="gd-scope"><div data-testid={testId}>{body}</div></VhThemeProvider>
      </BottomSheet>
    );
  }

  return (
    <Dialog open aria-labelledby={titleId} onClose={onClose} PaperProps={{ className: 'gd-dlg' }}>
      <VhThemeProvider className="gd-scope">
        <div data-testid={testId}>
          <header className="gd-head">
            <span className="gd-kline" aria-hidden="true" />
            <VhIcon name={icon} size={26} />
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="gd-close" aria-label={closeLabel} onClick={onClose}><VhIcon name="close" size={20} /></button>
          </header>
          {body}
          <footer className="gd-foot">{foot}</footer>
        </div>
      </VhThemeProvider>
    </Dialog>
  );
}
