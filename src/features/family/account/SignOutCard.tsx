import Button from '@mui/material/Button';

import { VhIcon } from '../../../components/vh';
import type { Translate } from '../../scorecard/translate';

import { AccountCard } from './AccountCard';

export interface SignOutCardProps {
  email: string;
  busy: boolean;
  onSignOut: () => void;
  t: Translate;
}

/** Sign out: "Signed in as {email} on this device." and "Sign out" (with a question first when stamps wait). */
export function SignOutCard({ email, busy, onSignOut, t }: SignOutCardProps) {
  const k = (key: string, options?: Record<string, unknown>) => t(`family.account.signOut.${key}`, options);
  return (
    <AccountCard icon="signout" title={k('title')}>
      <p className="acc-wrap">{k('text', { email })}</p>
      <div className="acc-row">
        <Button size="small" startIcon={<VhIcon name="signout" />} onClick={onSignOut} disabled={busy}>{k('button')}</Button>
      </div>
    </AccountCard>
  );
}
