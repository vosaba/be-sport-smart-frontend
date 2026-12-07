import { useEffect } from 'react';

import { useAccountKind } from '../hooks/useAccountKind';
import { useAthleteStore } from '../stores/AthleteStore';
import { useUserStore } from '../stores/UserStore';

/**
 * Keeps AthleteStore on the signed-in parent: loads the athletes when a parent signs in (or the page opens signed
 * in), and drops everything when they sign out or another account signs in. Staff and guests load nothing.
 */
export function AthleteSync() {
  const account = useAccountKind();
  const userId = useUserStore((s) => s.userId);

  useEffect(() => {
    if (account === 'loading') return;
    useAthleteStore.getState().startSession({ parentUserId: userId, active: account === 'parent' });
  }, [account, userId]);

  return null;
}
