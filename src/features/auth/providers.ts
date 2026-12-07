import { storeReturnTo } from '../../helpers/returnPath';
import { IdentityService } from '../../services/identity-service/IdentityService';

const identityService = new IdentityService();

/**
 * Leaves for Google or GitHub. The page the parent came for is kept in sessionStorage (`bss.returnTo`) first: the
 * provider brings them back to `/`, and B3b's landing redirect reads the key there (routing/guards.tsx).
 */
export function signInWithProvider(provider: 'google' | 'github', next: string | null): void {
  storeReturnTo(next);
  window.location.assign(identityService.getOAuthUrl(provider));
}
