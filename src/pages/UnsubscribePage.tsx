import Button from '@mui/material/Button';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';

import { CardFrame, VhIcon, type VhIconName } from '../components/vh';
import { useStaticTranslation } from '../hooks/UseTranslation';
import { routes } from '../routes';
import {
  type NotificationErrorKind, notificationService, toNotificationError, type UnsubscribedCategory,
} from '../services/notification-service/NotificationService';
import { useUserStore } from '../stores/UserStore';
import { VhThemeProvider } from '../theme/vh/VhThemeProvider';

import { tokenFromHash } from './unsubscribeToken';

import './UnsubscribePage.css';

type State =
  | { kind: 'working' }
  | { kind: 'done'; category: UnsubscribedCategory }
  | { kind: 'expired' }
  | { kind: 'failed'; reason: Exclude<NotificationErrorKind, 'linkInvalid' | 'invalid' | 'unauthorized'> };

/** Takes the token out of the address before anything else runs (history, telemetry, a shared screen). */
function takeTokenFromAddress(): string | null {
  const token = tokenFromHash(window.location.hash);
  if (window.location.hash) {
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`);
  }
  return token;
}

function Frame({ children }: { children: ReactNode }) {
  const { t } = useStaticTranslation();
  return (
    <VhThemeProvider className="unsub">
      <main className="unsub__in">
        <RouterLink to={routes.home} className="unsub__logo">
          <img src="/assets/vh/logo-primary.svg" alt={t('unsubscribe.home')} />
        </RouterLink>
        <CardFrame className="unsub__card" component="section">{children}</CardFrame>
      </main>
    </VhThemeProvider>
  );
}

function Message({ icon, title, text, action, busy = false }: { icon: VhIconName; title: string; text?: string; action?: ReactNode; busy?: boolean }) {
  return (
    <div className="unsub__msg" role={busy ? 'status' : undefined}>
      <span className={busy ? 'unsub__ic unsub__ic--busy' : 'unsub__ic'} aria-hidden="true"><VhIcon name={icon} size={28} /></span>
      <h1 className="unsub__title">{title}</h1>
      {text && <p className="unsub__text">{text}</p>}
      {action && <div className="unsub__act">{action}</div>}
    </div>
  );
}

/**
 * /unsubscribe (G5-C4; README decision 7): the link at the foot of every notification email. Works without signing
 * in. Full screen, no shell, like sign-in; built from B3 components (no design). It reads `#t=`, removes it from the
 * address with history.replaceState, then calls UnsubscribeEmail. States: working, done (the category's copy), link
 * expired or not valid, and couldn't reach / too many tries / server (Try again, with the token kept in memory).
 */
export function UnsubscribePage() {
  const { t } = useStaticTranslation();
  const signedIn = useUserStore((s) => s.isSignedIn);
  const [state, setState] = useState<State>({ kind: 'working' });
  const token = useRef<string | null>(null);
  const started = useRef(false);

  const run = useCallback(async () => {
    if (!token.current) {
      setState({ kind: 'expired' });
      return;
    }
    setState({ kind: 'working' });
    try {
      const category = await notificationService.unsubscribe(token.current);
      setState({ kind: 'done', category });
    } catch (error) {
      const { kind } = toNotificationError(error);
      if (kind === 'linkInvalid' || kind === 'invalid' || kind === 'unauthorized') setState({ kind: 'expired' });
      else setState({ kind: 'failed', reason: kind });
    }
  }, []);

  useEffect(() => {
    // Once per page (React's development double effect included): the token is gone from the address after this.
    if (started.current) return;
    started.current = true;
    token.current = takeTokenFromAddress();
    void run();
  }, [run]);

  const next = signedIn
    ? <Button component={RouterLink} to={routes.family} variant="contained" color="gold">{t('unsubscribe.toFamily')}</Button>
    : <Button component={RouterLink} to={routes.signIn} variant="contained" color="gold">{t('unsubscribe.signIn')}</Button>;

  let content: ReactNode;
  switch (state.kind) {
    case 'working':
      content = <Message icon="mail" title={t('unsubscribe.working')} busy />;
      break;
    case 'done':
      content = <Message icon="check" title={t('unsubscribe.doneTitle')} text={t(`unsubscribe.done.${state.category ?? 'other'}`)} action={next} />;
      break;
    case 'expired':
      content = <Message icon="clock" title={t('unsubscribe.expiredTitle')} text={t('unsubscribe.expired')} action={next} />;
      break;
    case 'failed':
      content = (
        <Message icon="offline" title={t(`unsubscribe.${state.reason}Title`)} text={t(`unsubscribe.${state.reason}`)}
          action={<Button variant="contained" color="gold" onClick={() => void run()}>{t('unsubscribe.retry')}</Button>} />
      );
      break;
  }

  return <Frame><div aria-live="polite">{content}</div></Frame>;
}
