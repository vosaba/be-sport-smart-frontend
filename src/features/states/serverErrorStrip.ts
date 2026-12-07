// A page whose refresh failed while it still shows its last results says so in the announcer strip (G6-C7, p14 B
// "Server error: the last results stay"): the page's own lead, a short rest, and Retry. The rest is the short message
// for the failure (src/helpers/apiErrors.ts), never the server's text; a 5xx, or anything that isn't an answer with a
// code, is "These are the last ones we had." No answer at all and a 401 are not announced here (the strip already says
// "You're offline" / "You've been signed out").
import { apiErrorMessage, apiErrorParts } from '../../helpers/apiErrors';
import { announceServerError, clearServerError } from '../../stores/ConnectionStore';

type Translate = (key: string, options?: Record<string, unknown>) => string;

export interface ServerErrorOptions {
  /** One notice per source (a page); the page clears it when it recovers or goes away. */
  source: string;
  /** The page's lead, e.g. "Couldn't refresh the standings." */
  lead: string;
  retry?: () => void;
}

export function announceFailure(error: unknown, { source, lead, retry }: ServerErrorOptions, t: Translate): void {
  const { kind, code } = apiErrorParts(error);
  if (kind === 'offline' || kind === 'unauthorized') {
    clearServerError(source);
    return;
  }
  const keptLast = kind === 'server' && !(code === 'CatalogNotReady');
  announceServerError({ source, lead, rest: keptLast ? t('states.serverError.keptLast') : apiErrorMessage(error, t), retry });
}

export { clearServerError };
