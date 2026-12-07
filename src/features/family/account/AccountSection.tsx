import useMediaQuery from '@mui/material/useMediaQuery';
import { useCallback, useEffect, useId, useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router-dom';

import { now } from '../../../domain/clock';
import { useStaticTranslation } from '../../../hooks/UseTranslation';
import { routes } from '../../../routes';
import { accountService, toAccountError } from '../../../services/account-service/AccountService';
import { useAccountStore } from '../../../stores/AccountStore';
import { useFamilyResults } from '../../../stores/athleteSource';
import { useUserStore } from '../../../stores/UserStore';
import { useNotificationPreferencesStore } from '../../notifications/notificationPreferencesStore';
import { NOTIFICATION_SETTINGS_READY } from '../../notifications/sources';
import { usePendingStampCount } from '../../scorecard/pendingStampsStore';
import type { Translate } from '../../scorecard/translate';
import { PHONE_QUERY } from '../../shell/useShell';
import { useSignOut } from '../../shell/useSignOut';
import { showEditorToast } from '../athletes/athleteEditorStore';

import { accountErrorText, exportFileName, saveJsonFile } from './accountCopy';
import { AccountDialog } from './AccountDialog';
import { type AccountSheet, AccountRows, AccountSheetFrame } from './AccountRows';
import { forgetDeletedAccount } from './accountSession';
import { ChangePasswordDialog } from './ChangePasswordDialog';
import { DeleteAccountDialog } from './DeleteAccountDialog';
import { EditProfileDialog } from './EditProfileDialog';
import { NotificationsCard } from './NotificationsCard';
import { notificationsSummary } from './notificationsSummary';
import { PrivacyDataCard } from './PrivacyDataCard';
import { ProfileCard } from './ProfileCard';
import { SignOutCard } from './SignOutCard';

import './account.css';

/** Where the section is drawn: under the Family grid, beside the one athlete's card, on the phone, or on the no-athlete page. */
export type AccountLayout = 'family' | 'profile' | 'phone' | 'none';

type Dialog = 'edit' | 'password' | 'delete' | 'signOut' | null;

/**
 * The account on Family (G4-C7; design Family A, ACC4 and acc_list): h2 "Account" and the cards Profile, Privacy &
 * data and Sign out, in one row ('family', and the no-athlete page), a 2 × 2 grid beside the card ('profile'), or rows
 * that open full-screen sheets ('phone', and the no-athlete page on a phone).
 *
 * The Notifications card (G5-C4) is the second card, and the phone's second row; NOTIFICATION_SETTINGS_READY hid it
 * until it was wired (README decision 9). No admin link here: admin links live in the bar (G1-C3).
 */
export function AccountSection({ layout }: { layout: AccountLayout }) {
  const { t: ts } = useStaticTranslation();
  const t: Translate = useCallback((key, options) => ts(key, options ?? {}) as string, [ts]);
  const k = (key: string, options?: Record<string, unknown>) => t(`family.account.${key}`, options);
  const phoneQuery = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const phone = layout === 'phone' || (layout === 'none' && phoneQuery);
  const navigate = useNavigate();
  const headingId = useId();

  const userId = useUserStore((s) => s.userId);
  const userEmail = useUserStore((s) => s.userEmail);
  const account = useAccountStore((s) => (s.userId === (userId ?? null) ? s.account : null));
  const status = useAccountStore((s) => s.status);
  const notificationPrefs = useNotificationPreferencesStore();
  const preferences = notificationPrefs.userId === (userId ?? null) ? notificationPrefs.preferences : null;
  const family = useFamilyResults();
  const pending = usePendingStampCount();
  const signOut = useSignOut();

  const [dialog, setDialog] = useState<Dialog>(null);
  const [sheet, setSheet] = useState<AccountSheet | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (userId) void useAccountStore.getState().ensureLoaded(userId);
    if (userId && NOTIFICATION_SETTINGS_READY) void useNotificationPreferencesStore.getState().ensureLoaded(userId);
  }, [userId]);

  const email = account?.email ?? userEmail ?? '';
  const athletes = family.athletes;
  const athleteNames = athletes.map((a) => a.name ?? '').filter(Boolean);
  const openCombineDay = athletes.some((a) => !!family.summaryById?.[a.id]?.openCombineDayRequestOn);

  const download = async () => {
    setDownloading(true);
    setDownloadError(null);
    try {
      const data = await accountService.exportMyData();
      saveJsonFile(data, exportFileName(now()));
    } catch (e) {
      const error = toAccountError(e);
      setDownloadError(error.kind === 'unauthorized' || error.kind === 'offline' ? accountErrorText(error, t) : k('privacy.downloadFailed'));
    } finally {
      setDownloading(false);
    }
  };

  const runSignOut = async () => {
    setDialog(null);
    setSigningOut(true);
    await signOut();
    setSigningOut(false);
  };
  const startSignOut = () => {
    if (pending > 0) setDialog('signOut');
    else void runSignOut();
  };

  const deleted = () => {
    setDialog(null);
    // Home first, committed before the session ends: a guest on /family is sent to sign in (G6-C3), not to the start page.
    flushSync(() => navigate(routes.home));
    forgetDeletedAccount();
    showEditorToast(k('delete.done'));
  };
  const signInAgain = () => {
    // The server ended this device's session when the delete stopped halfway; signing in and deleting again finishes it.
    setDialog(null);
    useAccountStore.getState().reset();
    useUserStore.getState().endSession();
    navigate(routes.signIn);
  };

  const profile = (bare: boolean) => (
    <ProfileCard account={account} status={status} bare={bare} t={t}
      onEdit={() => setDialog('edit')} onChangePassword={() => setDialog('password')}
      onRetry={() => void useAccountStore.getState().reload()} />
  );
  const privacy = (bare: boolean) => (
    <PrivacyDataCard bare={bare} t={t} downloading={downloading} downloadError={downloadError} onDownload={() => void download()}
      canDelete={!!account} onDelete={() => setDialog('delete')} />
  );

  const notifications = (bare: boolean) => (
    <NotificationsCard bare={bare} t={t}
      preferences={preferences}
      status={notificationPrefs.status} saveFailed={notificationPrefs.saveFailed}
      onChange={(category, channel, value) => void notificationPrefs.setPreference(category, channel, value)}
      onRetry={() => void notificationPrefs.reload()} />
  );

  const profileLine = account ? [account.displayName, account.email].filter(Boolean).join(' · ') : '';

  return (
    <section className={`acc acc--${phone ? 'phone' : layout}`} aria-labelledby={headingId}>
      <h2 id={headingId} className={layout === 'profile' ? 'fam-sr' : phone ? 'acc-h2 acc-h2--phone' : 'acc-h2'}>{k('title')}</h2>
      {phone ? (
        <AccountRows profileLine={profileLine} onOpen={setSheet} onSignOut={startSignOut} signingOut={signingOut} t={t}
          notificationsLine={NOTIFICATION_SETTINGS_READY ? notificationsSummary(preferences, t) : null} />
      ) : (
        <div className={layout === 'profile' ? 'acc-grid acc-grid--two' : NOTIFICATION_SETTINGS_READY ? 'acc-grid acc-grid--four' : 'acc-grid'}>
          {profile(false)}
          {NOTIFICATION_SETTINGS_READY && notifications(false)}
          {privacy(false)}
          <SignOutCard email={email} busy={signingOut} onSignOut={startSignOut} t={t} />
        </div>
      )}

      {sheet === 'profile' && (
        <AccountSheetFrame title={k('rows.profile')} onClose={() => setSheet(null)} closeLabel={k('close')}>{profile(true)}</AccountSheetFrame>
      )}
      {sheet === 'notifications' && (
        <AccountSheetFrame title={k('rows.notifications')} onClose={() => setSheet(null)} closeLabel={k('close')}>{notifications(true)}</AccountSheetFrame>
      )}
      {sheet === 'privacy' && (
        <AccountSheetFrame title={k('rows.privacy')} onClose={() => setSheet(null)} closeLabel={k('close')}>{privacy(true)}</AccountSheetFrame>
      )}

      {dialog === 'edit' && account && <EditProfileDialog account={account} onClose={() => setDialog(null)} t={t} />}
      {dialog === 'password' && account && (
        <ChangePasswordDialog email={account.email} onClose={() => setDialog(null)} t={t}
          onChanged={() => { setDialog(null); showEditorToast(k('password.done')); }} />
      )}
      {dialog === 'delete' && account && (
        <DeleteAccountDialog account={account} athleteNames={athleteNames} openCombineDay={openCombineDay} t={t}
          onClose={() => setDialog(null)} onDeleted={deleted} onSignInAgain={signInAgain} />
      )}
      {dialog === 'signOut' && <SignOutAnyway count={pending} onStay={() => setDialog(null)} onSignOut={() => void runSignOut()} t={t} />}
    </section>
  );
}

/** "{n} stamps aren’t saved yet. Sign out anyway?" with "Stay" and "Sign out" (G1-C6's kept stamps). */
function SignOutAnyway({ count, onStay, onSignOut, t }: { count: number; onStay: () => void; onSignOut: () => void; t: Translate }) {
  const textId = useId();
  const k = (key: string, options?: Record<string, unknown>) => t(`family.account.signOut.${key}`, options);
  return (
    <AccountDialog title={k('title')} role="alertdialog" describedBy={textId} onClose={onStay} onSubmit={onSignOut}
      submitLabel={k('button')} submitIcon="signout" cancelLabel={k('stay')} closeLabel={t('family.account.close')}>
      <p id={textId} className="acc-dlg__q">{k('pending', { count })}</p>
    </AccountDialog>
  );
}
