import { type AccountKind, accountKind } from '../domain/roles';
import { useUserStore } from '../stores/UserStore';

/** 'loading' until the first user check has answered (UserStore.isInitialized), then who the account is. */
export function useAccountKind(): AccountKind | 'loading' {
  const isInitialized = useUserStore((s) => s.isInitialized);
  const isSignedIn = useUserStore((s) => s.isSignedIn);
  const roles = useUserStore((s) => s.userRoles);
  return isInitialized ? accountKind(isSignedIn, roles) : 'loading';
}
