import { useSnackbar } from 'notistack';
import { useCallback, useEffect } from 'react';

import type { SaveError } from '../../domain/athlete';
import { measureLabel } from '../../domain/measures';
import { useAccountKind } from '../../hooks/useAccountKind';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { useAthleteStore } from '../../stores/AthleteStore';
import { useUserStore } from '../../stores/UserStore';

import {
  bindPendingStamps, flushPendingStamps, type PendingStamp, setDropNotice, usePendingStampsStore,
} from './pendingStampsStore';
import { keptCopy } from './slipCopy';
import { saveErrorText } from './slipValue';
import type { Translate } from './translate';

/** "Couldn’t save Height." plus the code's text when the server sent one. */
function droppedText(measureLabel: string, measure: string, error: SaveError, t: Translate): string {
  const head = keptCopy('dropped', t, { measure: measureLabel });
  return error.kind === 'invalid' && error.code ? `${head} ${saveErrorText(error, measure, t)}` : head;
}

/**
 * Keeps the stamps kept on this device (G1-C6) on the signed-in parent and sends them when it can:
 * - loads the parent's stamps when a parent is signed in (none for guests and staff; they stay in the parent's key
 *   after sign out, until they save or G4-C7's confirmed sign out clears them);
 * - flushes at app start (once GetAthletes has answered), on the browser's `online` event, and after a sign-in;
 * - shows the snackbar for stamps the server refused later (invalid) or whose athlete is gone (notFound).
 * Mounted once, next to AthleteSync.
 */
export function PendingStampsSync() {
  const account = useAccountKind();
  const userId = useUserStore((s) => s.userId);
  const listReady = useAthleteStore((s) => s.status === 'ready' && s.sessionKey !== null);
  const parentUserId = useAthleteStore((s) => s.parentUserId);
  const { enqueueSnackbar } = useSnackbar();
  const { t: ts } = useStaticTranslation();
  const t: Translate = useCallback((key, options) => ts(key, options ?? {}) as string, [ts]);

  const parent = account === 'parent' ? userId ?? null : null;
  useEffect(() => {
    if (account === 'loading') return;
    bindPendingStamps(parent);
  }, [account, parent]);

  // App start, and a list loaded for a parent who just signed in (not on every new stamp: a rate limit waits).
  useEffect(() => {
    if (parent && listReady && parentUserId === parent) void flushPendingStamps();
  }, [parent, listReady, parentUserId]);

  useEffect(() => {
    const online = () => { void flushPendingStamps(); };
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, []);

  // After a sign-in (the same parent again, after the session ran out): every user check that ends signed in.
  useEffect(() => useUserStore.subscribe((state, previous) => {
    if (previous.loading && !state.loading && state.isSignedIn && usePendingStampsStore.getState().kind === 'unauthorized') {
      void flushPendingStamps();
    }
  }), []);

  useEffect(() => {
    setDropNotice((dropped: PendingStamp[], error: SaveError) => {
      for (const item of dropped) {
        enqueueSnackbar(droppedText(measureLabel(item.measure, t), item.measure, error, t), { variant: 'error' });
      }
    });
    return () => setDropNotice(null);
  }, [enqueueSnackbar, t]);

  return null;
}
