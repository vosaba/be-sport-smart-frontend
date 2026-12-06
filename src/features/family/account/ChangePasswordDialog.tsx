import { useState } from 'react';

import { accountService, toAccountError } from '../../../services/account-service/AccountService';
import type { Translate } from '../../scorecard/translate';

import { accountErrorText } from './accountCopy';
import { AccountDialog, AccountField } from './AccountDialog';

export interface ChangePasswordDialogProps {
  /** For password managers: the account the passwords belong to (a hidden username field). */
  email: string;
  onClose: () => void;
  /** After 204: the page toasts "Password changed." This device stays signed in. */
  onChanged: () => void;
  t: Translate;
}

/**
 * "Change password": current and new password. The server's answers show inline: a wrong current password, too many
 * tries (the lockout also pauses sign-in for a few minutes), and Identity's rules for the new one, listed.
 */
export function ChangePasswordDialog({ email, onClose, onChanged, t }: ChangePasswordDialogProps) {
  const k = (key: string, options?: Record<string, unknown>) => t(`family.account.${key}`, options);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; details?: string[] } | null>(null);

  const change = async () => {
    setBusy(true);
    setError(null);
    try {
      await accountService.changePassword(current, next);
      onChanged();
    } catch (e) {
      const accountError = toAccountError(e);
      setBusy(false);
      setError({ text: accountErrorText(accountError, t), details: accountError.kind === 'invalid' ? accountError.details : undefined });
    }
  };

  return (
    <AccountDialog title={k('password.title')} onClose={onClose} onSubmit={() => void change()}
      submitLabel={busy ? k('password.changing') : k('password.submit')} submitIcon="lock" submitDisabled={!current || !next} busy={busy}
      cancelLabel={k('cancel')} closeLabel={k('close')}
      error={error && (
        <>
          <span>{error.text}</span>
          {error.details && <ul className="acc-rules">{error.details.map((d) => <li key={d}>{d}</li>)}</ul>}
        </>
      )}>
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <AccountField label={k('password.current')}>
        {({ inputId, describedBy }) => (
          <input id={inputId} className="af-input" type="password" name="current-password" autoComplete="current-password" value={current}
            onChange={(e) => setCurrent(e.target.value)} aria-describedby={describedBy} />
        )}
      </AccountField>
      <AccountField label={k('password.new')} hint={k('password.note')}>
        {({ inputId, describedBy }) => (
          <input id={inputId} className="af-input" type="password" name="new-password" autoComplete="new-password" value={next}
            onChange={(e) => setNext(e.target.value)} aria-describedby={describedBy} />
        )}
      </AccountField>
    </AccountDialog>
  );
}
