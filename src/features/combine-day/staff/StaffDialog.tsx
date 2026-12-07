import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import useMediaQuery from '@mui/material/useMediaQuery';
import { type FormEvent, type ReactNode, useEffect, useId, useRef } from 'react';

import { VhIcon, type VhIconName } from '../../../components/vh';
import { useStaticTranslation } from '../../../hooks/UseTranslation';
import { VhThemeProvider } from '../../../theme/vh/VhThemeProvider';
import '../../family/athletes/athletes.css';
import { PHONE_QUERY } from '../../shell/useShell';

import './staff.css';

export interface StaffDialogProps {
  title: string;
  onClose: () => void;
  onSubmit: () => void;
  submitLabel: string;
  submitIcon?: VhIconName;
  /** primary (navy), gold (results) or secondary (red: cancel). */
  submitColor?: 'primary' | 'gold' | 'secondary';
  submitDisabled?: boolean;
  busy?: boolean;
  /** The server's message, at the top of the body (role="alert", focused when it appears). */
  error?: ReactNode;
  children: ReactNode;
}

/**
 * The staff page's dialog (p10 A): the athlete dialog's frame (navy top line, title, ✕, Close and the action at the
 * foot), 560 px wide. A phone gets a full-screen sheet: Cancel and the title at the top, the action pinned at the foot,
 * so the forms stay usable at the venue. MUI keeps focus inside; Escape and ✕ close; focus returns to the button that
 * opened it.
 */
export function StaffDialog({
  title, onClose, onSubmit, submitLabel, submitIcon = 'check', submitColor = 'primary', submitDisabled = false, busy = false, error, children,
}: StaffDialogProps) {
  const { t } = useStaticTranslation();
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const titleId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const hasError = !!error;

  useEffect(() => {
    if (hasError) alertRef.current?.focus();
  }, [hasError]);

  const focusFirst = () => {
    // Someone who already clicked into a field before the opening transition ended keeps their place.
    if (formRef.current?.contains(document.activeElement) && document.activeElement !== formRef.current) return;
    formRef.current?.querySelector<HTMLElement>('input:not([hidden]):not([disabled]), textarea, select')?.focus();
  };
  const close = () => {
    if (!busy) onClose();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!busy && !submitDisabled) onSubmit();
  };

  const submitButton = (
    <Button type="submit" variant="contained" color={submitColor} startIcon={<VhIcon name={submitIcon} />} disabled={submitDisabled || busy} className="af-save">
      {submitLabel}
    </Button>
  );

  return (
    <Dialog open onClose={close} aria-labelledby={titleId} fullScreen={phone} TransitionProps={{ onEntered: focusFirst }}
      PaperProps={{ className: phone ? 'af-dlg af-dlg--phone cda-dlg' : 'af-dlg cda-dlg' }}>
      <VhThemeProvider className="af-scope">
        <form className="af-dlg-in" onSubmit={submit} noValidate ref={formRef}>
          {phone ? (
            <header className="af-top">
              <Button variant="text" onClick={close} disabled={busy} className="af-top-cancel">{t('combineDayStaff.dialog.cancel')}</Button>
              <h2 id={titleId}>{title}</h2>
              <span aria-hidden="true" />
            </header>
          ) : (
            <header className="af-head">
              <span className="af-kline" aria-hidden="true" />
              <h2 id={titleId}>{title}</h2>
              <button type="button" className="af-iconbtn af-close" aria-label={t('combineDayStaff.dialog.closeLabel')} onClick={close} disabled={busy}>
                <VhIcon name="close" />
              </button>
            </header>
          )}
          <div className="af-body cda-dlg__body">
            {error && (
              <div className="af-alert" role="alert" tabIndex={-1} ref={alertRef}>
                <VhIcon name="info" /><div>{error}</div>
              </div>
            )}
            {children}
          </div>
          {phone ? (
            <footer className="af-foot af-foot--phone">{submitButton}</footer>
          ) : (
            <footer className="af-foot">
              <span className="af-sp" />
              <Button variant="text" onClick={close} disabled={busy}>{t('combineDayStaff.dialog.close')}</Button>
              {submitButton}
            </footer>
          )}
        </form>
      </VhThemeProvider>
    </Dialog>
  );
}

export interface StaffFieldProps {
  label: string;
  /** Marks the label "optional". */
  optional?: boolean;
  hint?: string;
  error?: string | null;
  children: (ids: { inputId: string; describedBy: string | undefined; invalid: boolean }) => ReactNode;
}

/** A labelled field with its hint and error, as the athlete form draws them. */
export function StaffField({ label, optional, hint, error, children }: StaffFieldProps) {
  const { t } = useStaticTranslation();
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className="af-field">
      <label className="af-label" htmlFor={inputId}>
        {label}{optional && <span className="cda-opt"> {t('combineDayStaff.dialog.optional')}</span>}
      </label>
      {children({ inputId, describedBy, invalid: !!error })}
      {hint && <span className="af-hint" id={hintId}>{hint}</span>}
      {error && <span className="af-err" id={errorId}>{error}</span>}
    </div>
  );
}

/** The blue, gold, red or green note of the design (.xn). */
export function StaffNote({ tone = 'plain', children }: { tone?: 'plain' | 'gold' | 'green' | 'red'; children: ReactNode }) {
  return (
    <div className={`cda-note cda-note--${tone}`} role={tone === 'red' ? 'alert' : undefined}>
      <VhIcon name={tone === 'green' ? 'check' : 'info'} /><span>{children}</span>
    </div>
  );
}
