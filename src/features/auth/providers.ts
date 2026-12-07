import { storeReturnTo } from '../../helpers/returnPath';
import { IdentityService } from '../../services/identity-service/IdentityService';
import type { AccountIntent } from '../guest/guestLinks';
import { rememberImportContext } from '../guest/importContext';

const identityService = new IdentityService();

/**
 * Leaves for Google or GitHub. The page the parent came for is kept in sessionStorage (`bss.returnTo`) first: the
 * provider brings them back to `/`, and B3b's landing redirect reads the key there (routing/guards.tsx). The reason
 * the guest came (`intent`, G6-C4) is kept the same way, for the guest-card import that runs once they are back.
 */
export function signInWithProvider(provider: 'google' | 'github', next: string | null, intent: AccountIntent | null = null): void {
  storeReturnTo(next);
  rememberImportContext({ next, intent });
  window.location.assign(identityService.getOAuthUrl(provider));
}
