import Button from '@mui/material/Button';

import { VhIcon } from '../../../components/vh';
import type { Account } from '../../../services/account-service/AccountService';
import type { AccountStatus } from '../../../stores/AccountStore';
import type { Translate } from '../../scorecard/translate';

import { AccountCard } from './AccountCard';

export interface ProfileCardProps {
  account: Account | null;
  status: AccountStatus;
  onEdit: () => void;
  onChangePassword: () => void;
  onRetry: () => void;
  /** Inside the phone's sheet: no frame, no heading (the sheet has the title). */
  bare?: boolean;
  t: Translate;
}

/**
 * Profile (user icon): the parent's name large (the email when there is none), the email, "Edit profile" and
 * "Change password". Accounts without a password (Google or GitHub) get the provider line instead of the link.
 */
export function ProfileCard({ account, status, onEdit, onChangePassword, onRetry, bare = false, t }: ProfileCardProps) {
  const k = (key: string, options?: Record<string, unknown>) => t(`family.account.${key}`, options);
  let body;
  if (!account && status === 'error') {
    body = (
      <>
        <p>{k('loadFailed')}</p>
        <div className="acc-row">
          <Button size="small" startIcon={<VhIcon name="reschedule" />} onClick={onRetry}>{k('retry')}</Button>
        </div>
      </>
    );
  } else if (!account) {
    body = (
      <div className="acc-skel-wrap" role="status" aria-label={k('loading')}>
        <span className="acc-skel acc-skel--big" /><span className="acc-skel acc-skel--line" /><span className="acc-skel acc-skel--btn" />
      </div>
    );
  } else {
    body = (
      <>
        <p className="acc-big">{account.displayName ?? account.email}</p>
        {account.displayName && <p className="acc-muted acc-email">{account.email}</p>}
        <div className="acc-row">
          <Button size="small" startIcon={<VhIcon name="edit" />} onClick={onEdit}>{k('profile.edit')}</Button>
          {account.hasPassword && (
            <button type="button" className="acc-link vh-hit" onClick={onChangePassword}>{k('profile.changePassword')}</button>
          )}
        </div>
        {!account.hasPassword && <p className="acc-fine">{k('profile.noPassword')}</p>}
      </>
    );
  }
  return <AccountCard icon="user" title={k('profile.title')} bare={bare}>{body}</AccountCard>;
}
