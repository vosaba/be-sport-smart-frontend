import { useId } from 'react';
import { useNavigate } from 'react-router-dom';

import { useStaticTranslation } from '../../hooks/UseTranslation';
import { AccountDialog } from '../family/account/AccountDialog';

import { closeSessionExpired, expiredSignInPath, useSessionExpiryStore } from './sessionExpiry';

/**
 * "You've been signed out" (G6-C7, page map "Session expired"): a question without fields in G4-C7's dialog frame.
 * "Sign in" opens `/sign-in?reason=expired&next=<the page>`; "Not now", ✕ and Escape close it (the app is signed out
 * either way, and the stamps kept on this device wait in the parent's key until they sign in again).
 */
export function SessionExpiredDialog() {
  const open = useSessionExpiryStore((s) => s.open);
  const next = useSessionExpiryStore((s) => s.next);
  const navigate = useNavigate();
  const { t } = useStaticTranslation();
  const textId = useId();
  if (!open) return null;

  const signIn = () => {
    closeSessionExpired();
    navigate(expiredSignInPath(next));
  };

  return (
    <AccountDialog title={t('states.sessionExpired.title')} role="alertdialog" describedBy={textId}
      onClose={closeSessionExpired} onSubmit={signIn} submitLabel={t('states.sessionExpired.signIn')} submitIcon="lock"
      cancelLabel={t('states.sessionExpired.notNow')} closeLabel={t('states.sessionExpired.close')}>
      <div id={textId} className="acc-dlg__text">
        <p>{t('states.sessionExpired.text')}</p>
      </div>
    </AccountDialog>
  );
}
