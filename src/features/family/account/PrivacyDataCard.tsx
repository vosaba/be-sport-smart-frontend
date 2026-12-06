import Button from '@mui/material/Button';
import { Link as RouterLink } from 'react-router-dom';

import { Tag, VhIcon } from '../../../components/vh';
import { routes } from '../../../routes';
import type { Translate } from '../../scorecard/translate';

import { AccountCard } from './AccountCard';

export interface PrivacyDataCardProps {
  /** "Preparing your file…" while the export runs. */
  downloading: boolean;
  downloadError: string | null;
  onDownload: () => void;
  /** Off until the account has loaded (the dialog needs to know how the account confirms). */
  canDelete: boolean;
  onDelete: () => void;
  bare?: boolean;
  t: Translate;
}

/**
 * Privacy & data (shield): "Everything the cards hold, as one file.", "Download my data", the Privacy notice and
 * Terms (placeholder text, G6), and the danger link "Delete account and all cards".
 */
export function PrivacyDataCard({ downloading, downloadError, onDownload, canDelete, onDelete, bare = false, t }: PrivacyDataCardProps) {
  const k = (key: string) => t(`family.account.privacy.${key}`);
  return (
    <AccountCard icon="shield" title={k('title')} bare={bare}>
      <p>{k('text')}</p>
      <div className="acc-row">
        <Button size="small" startIcon={<VhIcon name="download" />} onClick={onDownload} disabled={downloading} aria-live="polite">
          {downloading ? k('preparing') : k('download')}
        </Button>
      </div>
      {downloadError && <p className="acc-err" role="alert">{downloadError}</p>}
      <p className="acc-line acc-legal">
        <RouterLink to={routes.privacy} className="acc-lk vh-hit">{k('privacyNotice')}</RouterLink>
        <span aria-hidden="true"> · </span>
        <RouterLink to={routes.terms} className="acc-lk vh-hit">{k('terms')}</RouterLink>
        <Tag>{k('placeholder')}</Tag>
      </p>
      <p className="acc-line">
        <button type="button" className="acc-link acc-link--del vh-hit" onClick={onDelete} disabled={!canDelete}>
          <VhIcon name="trash" />{k('delete')}
        </button>
      </p>
    </AccountCard>
  );
}
