import { useState } from 'react';

import { type Account, toAccountError } from '../../../services/account-service/AccountService';
import { useAccountStore } from '../../../stores/AccountStore';
import type { Translate } from '../../scorecard/translate';

import { accountErrorText } from './accountCopy';
import { AccountDialog, AccountField } from './AccountDialog';

/** The most characters a name may have (G4-C1: DisplayNameInvalid above it). */
export const DISPLAY_NAME_MAX = 60;

export interface EditProfileDialogProps {
  account: Account;
  onClose: () => void;
  t: Translate;
}

/**
 * "Edit profile": one field, "Your name". The server trims it; an empty name clears it, so the card shows the email
 * as its big line. The name is never logged.
 */
export function EditProfileDialog({ account, onClose, t }: EditProfileDialogProps) {
  const k = (key: string, options?: Record<string, unknown>) => t(`family.account.${key}`, options);
  const [name, setName] = useState(account.displayName ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tooLong = name.trim().length > DISPLAY_NAME_MAX;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await useAccountStore.getState().updateProfile(name.trim());
      onClose();
    } catch (e) {
      setBusy(false);
      setError(accountErrorText(toAccountError(e), t));
    }
  };

  return (
    <AccountDialog title={k('editProfile.title')} onClose={onClose} onSubmit={() => void save()}
      submitLabel={busy ? k('editProfile.saving') : k('editProfile.save')} submitDisabled={tooLong} busy={busy}
      cancelLabel={k('cancel')} closeLabel={k('close')} error={error}>
      <AccountField label={k('editProfile.name')} hint={k('editProfile.hint')}
        error={tooLong ? k('errors.nameTooLong', { max: DISPLAY_NAME_MAX }) : null}>
        {({ inputId, describedBy }) => (
          <input id={inputId} className={tooLong ? 'af-input af-input--err' : 'af-input'} type="text" autoComplete="name" value={name}
            onChange={(e) => setName(e.target.value)} aria-describedby={describedBy} aria-invalid={tooLong || undefined}
            />
        )}
      </AccountField>
    </AccountDialog>
  );
}
