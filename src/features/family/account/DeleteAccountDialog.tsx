import Button from '@mui/material/Button';
import { useId, useState } from 'react';

import { VhIcon } from '../../../components/vh';
import { type Account, accountService, toAccountError } from '../../../services/account-service/AccountService';
import type { Translate } from '../../scorecard/translate';

import { accountErrorText, allNames } from './accountCopy';
import { AccountDialog, AccountField } from './AccountDialog';

export interface DeleteAccountDialogProps {
  account: Account;
  /** Every athlete's name, in family order (none: the short sentence). */
  athleteNames: string[];
  /** Any athlete has an open Combine Day request (`latest.openCombineDayRequestOn`). */
  openCombineDay: boolean;
  onClose: () => void;
  /** 204: the account and every card are gone and the server signed this device out. */
  onDeleted: () => void;
  /** After a failure that signed this device out: open sign-in, so the parent can finish the delete. */
  onSignInAgain: () => void;
  t: Translate;
}

/**
 * "Delete your account?" (README open question 4: immediate and final). A password account confirms with the
 * password (counted toward the lockout); a Google or GitHub account types its email. "Delete account" stays off until
 * the field is filled. A server error after the delete started (DeleteAccountIncomplete, any 5xx) has already
 * signed this device out: "Sign in again to finish deleting your account." with "Sign in" (proposed copy).
 */
export function DeleteAccountDialog({ account, athleteNames, openCombineDay, onClose, onDeleted, onSignInAgain, t }: DeleteAccountDialogProps) {
  const k = (key: string, options?: Record<string, unknown>) => t(`family.account.${key}`, options);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const textId = useId();

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await accountService.deleteAccount(account.hasPassword ? { password: value } : { confirmEmail: value.trim() });
      onDeleted();
    } catch (e) {
      const accountError = toAccountError(e);
      setBusy(false);
      if (accountError.kind === 'server' || accountError.kind === 'unauthorized') {
        setSignedOut(true);
        setError(accountError.kind === 'server' ? k('delete.signInAgain') : accountErrorText(accountError, t));
      } else {
        setError(accountErrorText(accountError, t));
      }
    }
  };

  const sentence = athleteNames.length > 0
    ? k('delete.text', { names: allNames(athleteNames, t) })
    : k('delete.textNoAthletes');

  return (
    <AccountDialog title={k('delete.title')} onClose={onClose} onSubmit={() => void remove()}
      submitLabel={busy ? k('delete.deleting') : k('delete.submit')} submitIcon="trash" danger
      submitDisabled={!value.trim() || signedOut} busy={busy} cancelLabel={k('cancel')} closeLabel={k('close')} describedBy={textId}
      error={error && (
        <>
          <span>{error}</span>
          {signedOut && (
            <div className="acc-alert-act">
              <Button variant="contained" color="primary" size="small" startIcon={<VhIcon name="user" />} onClick={onSignInAgain}>
                {k('delete.signIn')}
              </Button>
            </div>
          )}
        </>
      )}>
      <div id={textId} className="acc-dlg__text">
        <p>{sentence}</p>
        {openCombineDay && <p className="acc-warn"><VhIcon name="ticket" /><span>{k('delete.combineDay')}</span></p>}
      </div>
      {!signedOut && (account.hasPassword ? (
        <>
          <input type="text" name="username" autoComplete="username" value={account.email} readOnly hidden />
          <AccountField label={k('delete.password')}>
            {({ inputId, describedBy }) => (
              <input id={inputId} className="af-input" type="password" name="password" autoComplete="current-password" value={value}
                onChange={(e) => setValue(e.target.value)} aria-describedby={describedBy} />
            )}
          </AccountField>
        </>
      ) : (
        <AccountField label={k('delete.email')}>
          {({ inputId, describedBy }) => (
            <input id={inputId} className="af-input" type="text" name="confirm-email" autoComplete="off" inputMode="email" autoCapitalize="none" value={value}
              onChange={(e) => setValue(e.target.value)} aria-describedby={describedBy} spellCheck={false} />
          )}
        </AccountField>
      ))}
    </AccountDialog>
  );
}
