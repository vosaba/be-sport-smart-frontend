import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import { type ReactNode, useId } from 'react';

import { VhIcon, type VhIconName } from '../../../components/vh';
import { VhThemeProvider } from '../../../theme/vh/VhThemeProvider';
import type { Translate } from '../../scorecard/translate';

import '../athletes/athletes.css';
import './account.css';

export type AccountSheet = 'profile' | 'privacy';

export interface AccountRowsProps {
  /** "Dana Parker · dana@parker.test" (only the email when there is no name; empty while loading). */
  profileLine: string;
  onOpen: (sheet: AccountSheet) => void;
  onSignOut: () => void;
  signingOut: boolean;
  t: Translate;
}

function Row({ icon, title, sub, onClick, disabled }: { icon: VhIconName; title: string; sub?: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="acc-rowbtn" onClick={onClick} disabled={disabled}>
      <VhIcon name={icon} />
      <span className="acc-rowbtn__t"><b>{title}</b>{sub && <small>{sub}</small>}</span>
      <VhIcon name="chevron-right" />
    </button>
  );
}

/**
 * The account on the phone (design acc_list): rows with an icon, title, subtitle and chevron. Profile and Privacy &
 * data open a full-screen sheet with that card's content; Sign out runs the sign-out flow. (G5-C4 adds the
 * Notifications row with its summary, after Profile.)
 */
export function AccountRows({ profileLine, onOpen, onSignOut, signingOut, t }: AccountRowsProps) {
  const k = (key: string) => t(`family.account.rows.${key}`);
  return (
    <div className="acc-rows">
      <Row icon="user" title={k('profile')} sub={profileLine || undefined} onClick={() => onOpen('profile')} />
      <Row icon="shield" title={k('privacy')} sub={k('privacySub')} onClick={() => onOpen('privacy')} />
      <Row icon="signout" title={k('signOut')} onClick={onSignOut} disabled={signingOut} />
    </div>
  );
}

export interface AccountSheetFrameProps {
  title: string;
  onClose: () => void;
  closeLabel: string;
  children: ReactNode;
}

/**
 * A full-screen sheet on the phone (the athlete editor's phone frame, G4-C3): the title in the middle and "Close" at
 * the top left, the card's content below. Focus stays inside; Escape closes; focus returns to the row.
 */
export function AccountSheetFrame({ title, onClose, closeLabel, children }: AccountSheetFrameProps) {
  const titleId = useId();
  return (
    <Dialog open fullScreen onClose={onClose} aria-labelledby={titleId} PaperProps={{ className: 'af-dlg af-dlg--phone acc-sheet' }}>
      <VhThemeProvider className="af-scope">
        <header className="af-top">
          <Button variant="text" onClick={onClose} className="af-top-cancel">{closeLabel}</Button>
          <h2 id={titleId}>{title}</h2>
          <span aria-hidden="true" />
        </header>
        <div className="af-body acc-sheet__body">{children}</div>
      </VhThemeProvider>
    </Dialog>
  );
}
