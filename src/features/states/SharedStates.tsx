import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

import config from '../../config';
import { setApiSessionHooks } from '../../services/RestService';
import {
  onReconnect, reportNetworkError, reportReachable, setConnectionProbe, watchConnection,
} from '../../stores/ConnectionStore';
import { useUserStore } from '../../stores/UserStore';

import { retryAfterReconnect } from './reconnectRetry';
import { SessionExpiredDialog } from './SessionExpiredDialog';
import { expireSession } from './sessionExpiry';

/** Any answer from the server counts (a 401 for a guest too). Not through axios, so it reports nothing itself. */
const probeServer = (): Promise<unknown> => fetch(`${config.backend.baseUrl}identity/getUserInfo`, {
  method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}', cache: 'no-store',
});

/**
 * The app-wide states of G6-C7, mounted once inside the router: wires the API interceptors (RestService) to the
 * connection store (offline banner) and to the session-expired dialog, watches the browser's online state, and runs the
 * stores' retries when the connection comes back. Renders the dialog.
 */
export function SharedStates() {
  const { pathname, search } = useLocation();
  const here = useRef(`${pathname}${search}`);
  here.current = `${pathname}${search}`;

  useEffect(() => setApiSessionHooks({
    isSignedIn: () => useUserStore.getState().isSignedIn,
    onSessionExpired: () => expireSession(here.current, () => useUserStore.getState().endSession()),
    onNetworkError: reportNetworkError,
    onReachable: reportReachable,
  }), []);

  useEffect(() => {
    const stopWatching = watchConnection();
    setConnectionProbe(probeServer);
    const stopRetry = onReconnect(retryAfterReconnect);
    return () => {
      stopWatching();
      stopRetry();
      setConnectionProbe(null);
    };
  }, []);

  return <SessionExpiredDialog />;
}
