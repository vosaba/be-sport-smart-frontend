import Button from '@mui/material/Button';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { flushPendingStamps, usePendingStampCount } from '../../features/scorecard/pendingStampsStore';
import { PHONE_QUERY } from '../../features/shell/useShell';
import { closeSessionExpired, expiredSignInPath, useSessionExpiryStore } from '../../features/states/sessionExpiry';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';
import { clearServerError, retryConnection, useConnectionStore } from '../../stores/ConnectionStore';
import { useUserStore } from '../../stores/UserStore';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';
import { VhIcon, type VhIconName } from '../vh';

import '../../features/states/states.css';

type Say = { kind: 'off' | 'err'; icon: VhIconName; lead: string; rest: string; action?: { label: string; gold?: boolean; run: () => void } };

/**
 * The announcer strip (G6-C7, p14 B): one place for what the app has to say about the connection and the session,
 * directly under the athlete tabs (the shell puts it there; a guest's full-screen 404 puts it under its logo bar). It
 * says one thing at a time, in this order: the session ran out ("You've been signed out", with Sign in; no dialog, the
 * page stays readable), the device or server is offline ("You're offline", with Retry), a page's refresh failed and it
 * keeps its last results (the page's own words, with Retry). The live region is always in the page, so screen readers
 * hear the line when it appears.
 */
export function AnnouncerStrip({ className }: { className?: string }) {
  const { t } = useStaticTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const expired = useSessionExpiryStore((s) => s.open);
  const next = useSessionExpiryStore((s) => s.next);
  const offline = useConnectionStore((s) => s.offline);
  const serverError = useConnectionStore((s) => s.serverError);
  const signedIn = useUserStore((s) => s.isSignedIn);
  const waiting = usePendingStampCount();
  const onSignInPage = pathname === routes.signIn;

  // Signed in again: the strip has done its job (the sign-in page says its own words on the way).
  useEffect(() => {
    if (expired && signedIn) closeSessionExpired();
  }, [expired, signedIn]);

  let say: Say | null = null;
  if (expired && !onSignInPage) {
    say = {
      kind: 'err', icon: 'signout',
      lead: t(phone ? 'states.sessionExpired.leadShort' : 'states.sessionExpired.lead'),
      rest: t(phone ? 'states.sessionExpired.restShort' : 'states.sessionExpired.rest'),
      action: { label: t('states.sessionExpired.signIn'), gold: true, run: () => navigate(expiredSignInPath(next)) },
    };
  } else if (offline) {
    const stamps = waiting > 0 && !phone ? ` ${t('states.offline.waiting', { count: waiting })}` : '';
    say = {
      kind: 'off', icon: 'offline',
      lead: t(phone ? 'states.offline.leadShort' : 'states.offline.lead'),
      rest: `${t(phone ? 'states.offline.restShort' : 'states.offline.rest')}${stamps}`,
      action: { label: t('states.retry'), run: () => { retryConnection(); void flushPendingStamps(); } },
    };
  } else if (serverError) {
    const { source, lead, rest, retry } = serverError;
    say = {
      kind: 'err', icon: 'info', lead, rest,
      action: retry ? { label: t('states.retry'), run: () => { clearServerError(source); retry(); } } : undefined,
    };
  }

  return (
    <div role="status" className={['vh-strip-live', className].filter(Boolean).join(' ')}>
      {say && (
        <VhThemeProvider className={`vh-strip vh-strip--${say.kind}`}>
          <div className="vh-strip__in">
            <VhIcon name={say.icon} />
            <span className="vh-strip__text"><b>{say.lead}</b> {say.rest}</span>
            {say.action && (
              <Button size="small" variant="contained" color={say.action.gold ? 'gold' : 'inherit'} className="vh-strip__btn"
                onClick={say.action.run}>
                {say.action.label}
              </Button>
            )}
          </div>
        </VhThemeProvider>
      )}
    </div>
  );
}
