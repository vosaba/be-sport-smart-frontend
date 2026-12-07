// The notice for a failed way-in call: the same words on every page for "too many tries", "offline" and "server".
// Pages pass their own text for the kinds that mean something particular there (wrong pair, email used).
import type { ReactNode } from 'react';

import { apiErrorMessage } from '../../helpers/apiErrors';
import { useStaticTranslation } from '../../hooks/UseTranslation';

import type { AuthError } from './authErrors';
import { Notice } from './AuthParts';

export interface ErrorNoticeProps {
  error: AuthError;
  /** Offline: "Retry" runs the call again. */
  onRetry?: () => void;
  /** What the page says for the kinds that are its own. Anything else falls to the shared words. */
  own?: Partial<Record<AuthError['kind'], ReactNode>>;
}

export function ErrorNotice({ error, onRetry, own }: ErrorNoticeProps) {
  const { t } = useStaticTranslation();
  const mine = own?.[error.kind];
  if (mine) return <Notice tone="red" icon="info" role="alert" focus>{mine}</Notice>;
  switch (error.kind) {
    case 'tooManyTries': {
      // The shared line (apiErrors: "Too many tries. Try again in 2 minutes."); its first sentence is the bold lead.
      const line = apiErrorMessage(error.source ?? error, (key, options) => t(key, options ?? {}) as string);
      const [, lead, rest] = /^(.+?[.!?])\s+(.*)$/.exec(line) ?? [];
      return (
        <Notice tone="red" icon="clock" role="alert" focus>
          {lead ? <><b>{lead}</b> {rest}</> : line}
        </Notice>
      );
    }
    case 'offline':
      return (
        <Notice tone="red" icon="offline" role="alert" focus>
          <b>{t('auth.common.errors.offlineTitle')}</b> {t('auth.common.errors.offlineText')}
          {onRetry && <button type="button" className="au-linkbtn vh-hit" onClick={onRetry}>{t('auth.common.retry')}</button>}
        </Notice>
      );
    default:
      return (
        <Notice tone="red" icon="info" role="alert" focus>
          {apiErrorMessage(error.source ?? error, (key, options) => t(key, options ?? {}) as string)}
        </Notice>
      );
  }
}
