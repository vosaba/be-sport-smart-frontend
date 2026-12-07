import Button from '@mui/material/Button';
import { Link as RouterLink } from 'react-router-dom';

import { signUpPath } from '../../features/guest/guestLinks';
import { KEEP_AFTER_BOXES, useKeepCardStore } from '../../features/guest/keepCard';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';
import { VhIcon } from '../vh/VhIcon';

import '../../features/guest/guest.css';

/**
 * "Keep Mia's card: create a free account. Nothing typed is lost." (design p12 A, the guest Scorecard): after three
 * stamped boxes, dismissible, remembered per device. Draws nothing before that, or once dismissed.
 */
export function KeepCard({ name, boxes }: { name: string | null; boxes: number }) {
  const { t } = useStaticTranslation();
  const dismissed = useKeepCardStore((s) => s.dismissed);
  if (dismissed || boxes < KEEP_AFTER_BOXES) return null;
  return (
    <section className="gu-keepcard" aria-label={name ? t('guest.keep.title', { name }) : t('guest.keep.titleNoName')} data-testid="keep-card">
      <span className="gu-keepcard__mark" aria-hidden="true"><VhIcon name="saved" size={26} /></span>
      <div className="gu-keepcard__text">
        <b>{name ? t('guest.keep.title', { name }) : t('guest.keep.titleNoName')}</b>
        <span>{t('guest.keep.text')}</span>
      </div>
      <Button component={RouterLink} to={signUpPath(routes.scorecard)} variant="contained" color="gold" className="gu-keepcard__go">{t('guest.keep.action')}</Button>
      <button type="button" className="gu-keepcard__x" aria-label={t('guest.keep.dismiss')} onClick={() => useKeepCardStore.getState().dismiss()}>
        <VhIcon name="close" size={18} />
      </button>
    </section>
  );
}
