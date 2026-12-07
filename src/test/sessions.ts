// Puts the user and athlete stores into a known state for hook and route tests.
import { useAthleteStore } from '../stores/AthleteStore';
import { useUserStore } from '../stores/UserStore';

export type TestAccount = 'loading' | 'guest' | 'parent' | 'staff' | 'parentAdmin';

const ROLES: Record<Exclude<TestAccount, 'loading' | 'guest'>, string[]> = {
  parent: ['User'],
  staff: ['Admin'],
  parentAdmin: ['User', 'Admin'],
};

/** Sets UserStore as the first user check would; the athlete store follows through startSession. */
export function setAccount(account: TestAccount, userId = 'parent-a'): void {
  useAthleteStore.getState().reset();
  if (account === 'loading') {
    useUserStore.setState({ isInitialized: false, isSignedIn: false, loading: true, userId: undefined, userRoles: undefined });
    return;
  }
  if (account === 'guest') {
    useUserStore.setState({ isInitialized: true, isSignedIn: false, loading: false, userId: undefined, userRoles: undefined, userEmail: undefined });
    return;
  }
  useUserStore.setState({
    isInitialized: true, isSignedIn: true, loading: false, userId, userRoles: ROLES[account], userEmail: 'dana@parker.test',
  });
}

/** Starts the parent's athlete session and waits for GetAthletes (it may fail). */
export async function startParentSession(userId = 'parent-a'): Promise<void> {
  useAthleteStore.getState().startSession({ parentUserId: userId, active: true });
  await useAthleteStore.getState().loadAthletes().catch(() => undefined);
}
