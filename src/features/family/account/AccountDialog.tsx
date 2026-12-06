import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import useMediaQuery from '@mui/material/useMediaQuery';
import { type FormEvent, type ReactNode, useEffect, useId, useRef } from 'react';

import { VhIcon } from '../../../components/vh';
import { VhThemeProvider } from '../../../theme/vh/VhThemeProvider';
import { PHONE_QUERY } from '../../shell/useShell';

import '../athletes/athletes.css';
import './account.css';

export interface AccountDialogProps {
  title: string;
  onClose: () => void;
  /** The primary action. A form submit, so Enter in a field sends it. */
  onSubmit: () => void;
  submitLabel: string;
  submitIcon?: 'check' | 'trash' | 'signout' | 'lock';
  submitDisabled?: boolean;
  /** Red primary (delete). */
  danger?: boolean;
  /** A call is running: the buttons wait and Escape does nothing. */
  busy?: boolean;
  cancelLabel: string;
  closeLabel: string;
  /** The server's message, at the top of the body (role="alert", focused when it appears). */
  error?: ReactNode;
  /** alertdialog for a question without fields (sign out with unsaved stamps). */
  role?: 'dialog' | 'alertdialog';
  /** Describes the dialog (alertdialog: the question). */
  describedBy?: string;
  children?: ReactNode;
}

/**
 * The account's dialogs (edit profile, change password, delete account, sign out anyway): the athlete dialog's frame
 * (G4-C3: navy top line, title, ✕, Cancel and the action at the foot), narrower. Phones get the same dialog with
 * 12 px margins. MUI keeps focus inside, Escape and ✕ cancel, and focus returns to the button that opened it.
 */
export function AccountDialog({
  title, onClose, onSubmit, submitLabel, submitIcon = 'check', submitDisabled = false, danger = false, busy = false,
  cancelLabel, closeLabel, error, role = 'dialog', describedBy, children,
}: AccountDialogProps) {
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const titleId = useId();
  const alertRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  // MUI's focus trap focuses the dialog itself on open; move on to the first field, or (a question without fields)
  // to the safe answer.
  const focusFirst = () => {
    const field = formRef.current?.querySelector<HTMLInputElement>('input:not([hidden]):not([disabled])');
    (field ?? cancelRef.current)?.focus();
  };

  // Focus the message when one appears (not on every render: the message is a new element each time).
  const hasError = !!error;
  useEffect(() => {
    if (hasError) alertRef.current?.focus();
  }, [hasError]);

  const close = () => {
    if (!busy) onClose();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!busy && !submitDisabled) onSubmit();
  };

  return (
    <Dialog open onClose={close} aria-labelledby={titleId} aria-describedby={describedBy} TransitionProps={{ onEntering: focusFirst }}
      PaperProps={{ className: phone ? 'af-dlg acc-dlg acc-dlg--phone' : 'af-dlg acc-dlg', role } as object}>
      <VhThemeProvider className="af-scope">
        <form className="af-dlg-in" onSubmit={submit} noValidate ref={formRef}>
          <header className="af-head">
            <span className="af-kline" aria-hidden="true" />
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="af-iconbtn af-close" aria-label={closeLabel} onClick={close} disabled={busy}>
              <VhIcon name="close" />
            </button>
          </header>
          <div className="af-body acc-dlg__body">
            {error && (
              <div className="af-alert" role="alert" tabIndex={-1} ref={alertRef}>
                <VhIcon name="info" /><div>{error}</div>
              </div>
            )}
            {children}
          </div>
          <footer className="af-foot acc-dlg__foot">
            <span className="af-sp" />
            <Button variant="text" onClick={close} disabled={busy} ref={cancelRef}>{cancelLabel}</Button>
            <Button type="submit" variant="contained" color={danger ? 'secondary' : 'primary'} startIcon={<VhIcon name={submitIcon} />}
              disabled={submitDisabled || busy}>
              {submitLabel}
            </Button>
          </footer>
        </form>
      </VhThemeProvider>
    </Dialog>
  );
}

export interface AccountFieldProps {
  label: string;
  hint?: string;
  error?: string | null;
  children: (ids: { inputId: string; describedBy: string | undefined }) => ReactNode;
}

/** A labelled field with its hint and error, as the athlete form draws them. */
export function AccountField({ label, hint, error, children }: AccountFieldProps) {
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className="af-field">
      <label className="af-label" htmlFor={inputId}>{label}</label>
      {children({ inputId, describedBy })}
      {hint && <span className="af-hint" id={hintId}>{hint}</span>}
      {error && <span className="af-err" id={errorId}>{error}</span>}
    </div>
  );
}
