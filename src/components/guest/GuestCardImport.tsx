import Button from '@mui/material/Button';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useCallback, useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { type Athlete } from '../../domain/athlete';
import { pronounsFor } from '../../domain/pronouns';
import { registerAfterSignIn, registerAfterSignUp, registerGuestCardSummary } from '../../features/auth/authExtensions';
import { openAdd, useAthleteEditorStore } from '../../features/family/athletes/athleteEditorStore';
import { type ImportDeps, importGuestCard } from '../../features/guest/guestImport';
import { cardHasContent, filledBoxLabels, guestCardSummarySource } from '../../features/guest/guestSummary';
import {
  clearImportContext, deferImport, isImportDeferred, peekImportContext, rememberImportContext,
} from '../../features/guest/importContext';
import { importRun } from '../../features/guest/importRun';
import {
  askExisting, askLimit, dismissSavedToast, hideFailedBanner, setRetrying, showFailedBanner, showSavedToast, useImportUi,
} from '../../features/guest/importStore';
import { PHONE_QUERY } from '../../features/shell/useShell';
import { useAccountKind } from '../../hooks/useAccountKind';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';
import { hasAppShell } from '../../routing/knownPath';
import { useAthleteStore } from '../../stores/AthleteStore';
import { readGuestCard, useGuestCardStore } from '../../stores/GuestCardStore';
import { useMeasuresStore } from '../../stores/MeasuresStore';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';
import { ToastCard } from '../vh/Toast';
import { VhIcon } from '../vh/VhIcon';

import { GuestDialog } from './GuestDialog';

import '../../features/guest/guest.css';

/** How long "Mia's card is saved" stays. */
export const SAVED_TOAST_MS = 7000;
/** How long the import waits for "Name your first athlete" to be on screen before it uses the dialog instead. */
const INLINE_WAIT_MS = 10_000;

function waitForInlineAdd(): Promise<void> {
  const ready = () => useAthleteEditorStore.getState().inlineAdd > 0;
  if (ready()) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = useAthleteEditorStore.subscribe(() => {
      if (!ready()) return;
      stop();
      clearTimeout(timer);
      resolve();
    });
    const timer = setTimeout(() => { stop(); resolve(); }, INLINE_WAIT_MS);
  });
}

function ImportDialogs({ phone }: { phone: boolean }) {
  const { t } = useStaticTranslation();
  const dialog = useImportUi((s) => s.dialog);
  if (!dialog) return null;
  const name = dialog.name;
  const possessive = pronounsFor(dialog.gender).possessive;
  const title = name ? t('guest.import.title', { name }) : t('guest.import.titleNoName');
  const text = name ? t('guest.import.text', { name }) : t('guest.import.textNoName');
  const detail = dialog.boxes.length > 0
    ? t('guest.import.boxes', { count: dialog.boxes.length, list: dialog.boxes.join(', '), possessive })
    : t('guest.import.boxesNone', { possessive });

  if (dialog.kind === 'limit') {
    return (
      <GuestDialog title={title} icon="saved" phone={phone} closeLabel={t('guest.import.close')} testId="import-limit"
        onClose={() => dialog.answer('keep')}
        actions={(
          <>
            <Button variant="contained" color="primary" onClick={() => dialog.answer('keep')}>{t('guest.import.keepForLater')}</Button>
            <Button onClick={() => dialog.answer('discard')}>{t('guest.import.discard')}</Button>
          </>
        )}>
        <p>{t('guest.import.limitText', { count: dialog.count })}</p>
      </GuestDialog>
    );
  }
  return (
    <GuestDialog title={title} icon="saved" phone={phone} closeLabel={t('guest.import.close')} testId="import-existing"
      onClose={() => dialog.answer('later')}
      actions={(
        <>
          <Button variant="contained" color="primary" onClick={() => dialog.answer('save')}>{t('guest.import.saveNew')}</Button>
          <Button onClick={() => dialog.answer('discard')}>{t('guest.import.discard')}</Button>
          <Button variant="text" onClick={() => dialog.answer('later')}>{t('guest.import.later')}</Button>
        </>
      )}>
      <p>{text}</p>
      <p className="gd-note"><VhIcon name="saved" /><span>{detail}</span></p>
    </GuestDialog>
  );
}

function SavedToast({ phone }: { phone: boolean }) {
  const { t } = useStaticTranslation();
  const toast = useImportUi((s) => s.toast);
  const id = toast?.id;
  useEffect(() => {
    if (id === undefined) return undefined;
    const timer = setTimeout(dismissSavedToast, SAVED_TOAST_MS);
    return () => clearTimeout(timer);
  }, [id]);
  if (!toast) return null;
  const possessive = pronounsFor(toast.gender).possessive;
  return (
    <VhThemeProvider className={phone ? 'gu-toast gu-toast--phone' : 'gu-toast'}>
      <ToastCard kind="ok" closeLabel={t('guest.import.dismiss')} onClose={dismissSavedToast}
        title={toast.name ? t('guest.import.savedTitle', { name: toast.name }) : t('guest.import.savedTitleNoName')}
        text={t('guest.import.savedText', { count: toast.boxes.length, possessive })} />
    </VhThemeProvider>
  );
}

function FailedBanner({ phone, onRetry }: { phone: boolean; onRetry: () => void }) {
  const { t } = useStaticTranslation();
  const banner = useImportUi((s) => s.banner);
  if (!banner) return null;
  return (
    <VhThemeProvider className={phone ? 'gu-fail gu-fail--phone' : 'gu-fail'}>
      <div className="gu-fail__box" role="alert" data-testid="import-failed">
        <VhIcon name="offline" size={22} />
        <span className="gu-fail__msg">
          <b>{banner.name ? t('guest.import.failedTitle', { name: banner.name }) : t('guest.import.failedTitleNoName')}</b>{' '}
          {t('guest.import.failedText')}
        </span>
        <Button size="small" startIcon={<VhIcon name="reschedule" />} disabled={banner.retrying} onClick={onRetry}>
          {banner.retrying ? t('guest.import.retrying') : t('guest.import.retry')}
        </Button>
        <button type="button" className="gu-fail__x" aria-label={t('guest.import.dismiss')} onClick={hideFailedBanner}><VhIcon name="close" size={18} /></button>
      </div>
    </VhThemeProvider>
  );
}

/**
 * Saves the guest's card once the parent is signed in (G6-C4), mounted at the app root. It also plugs the guest card
 * into the way-in pages (their "Your card comes with you" lines) and into sign-up and sign-in (what to remember about
 * where the parent was going), through G6-C2's extension points. The work itself is `importGuestCard`.
 */
export function GuestCardImport() {
  const { t } = useStaticTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const account = useAccountKind();
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const listStatus = useAthleteStore((s) => s.status);
  const hasContent = useGuestCardStore((s) => cardHasContent(s));

  // The way-in pages read the card; sign-up and sign-in remember where the parent was going.
  useEffect(() => {
    const stopSummary = registerGuestCardSummary(guestCardSummarySource(t));
    const stopUp = registerAfterSignUp(({ next, intent, navigate: go }) => {
      if (cardHasContent(readGuestCard())) {
        // A new account has no athlete: Family offers "Name your first athlete", prefilled from the card.
        rememberImportContext({ next, intent });
        go(routes.family, { replace: true });
        return true;
      }
      if (next) {
        go(next, { replace: true });
        return true;
      }
      return false;
    });
    const stopIn = registerAfterSignIn(({ next, intent }) => {
      if (cardHasContent(readGuestCard())) rememberImportContext({ next, intent });
      return false;
    });
    return () => { stopSummary(); stopUp(); stopIn(); };
  }, [t]);

  const deps = useMemo<ImportDeps>(() => ({
    readCard: readGuestCard,
    athletes: () => useAthleteStore.getState().athletes,
    measures: async () => {
      try {
        return await useMeasuresStore.getState().ensureLoaded();
      } catch {
        return [];
      }
    },
    boxLabels: (card) => filledBoxLabels(card, t),
    showFirstAthletePage: async () => {
      if (window.location.pathname !== routes.family) navigate(routes.family, { replace: true });
      await waitForInlineAdd();
    },
    openAdd: (initialValues, options): Promise<Athlete | null> => openAdd(initialValues, options),
    askExisting,
    askLimit,
    setImportedAthleteId: (id) => useGuestCardStore.getState().setImportedAthleteId(id),
    select: (athleteId) => { useAthleteStore.getState().selectAthlete(athleteId, 'link'); },
    saveValues: (athleteId, stamps) => useAthleteStore.getState().saveValues(athleteId, stamps),
    clearCard: () => { useGuestCardStore.getState().clear(); },
    saved: showSavedToast,
    go: (path) => navigate(path),
    addAnother: () => { void openAdd(); },
  }), [navigate, t]);

  const run = useCallback(async () => {
    if (importRun.running) return;
    importRun.running = true;
    try {
      const result = await importGuestCard(peekImportContext(), deps);
      if (result === 'failed') {
        importRun.failed = true;
        showFailedBanner(readGuestCard().name);
        return;
      }
      importRun.failed = false;
      hideFailedBanner();
      if (result === 'cancelled' || result === 'later') deferImport();
      clearImportContext();
    } finally {
      importRun.running = false;
      setRetrying(false);
    }
  }, [deps]);

  const retry = useCallback(() => {
    setRetrying(true);
    importRun.failed = false;
    void run();
  }, [run]);

  const shell = hasAppShell(pathname);
  useEffect(() => {
    if (account === 'guest') {
      // Signed out: nothing of an earlier sign-in is left over.
      importRun.failed = false;
      return;
    }
    if (account !== 'parent' || !hasContent || !shell || listStatus !== 'ready' || importRun.failed || isImportDeferred()) return;
    void run();
  }, [account, hasContent, shell, listStatus, run, pathname]);

  return (
    <>
      <ImportDialogs phone={phone} />
      <SavedToast phone={phone} />
      <FailedBanner phone={phone} onRetry={retry} />
    </>
  );
}
