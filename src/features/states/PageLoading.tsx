import CircularProgress from '@mui/material/CircularProgress';

import { useStaticTranslation } from '../../hooks/UseTranslation';

import './states.css';

/** A page that is waiting for the user check or the athlete list. */
export function PageLoading() {
  const { t } = useStaticTranslation();
  return (
    <div className="vh-state vh-state--loading" role="status" aria-label={t('states.loading')}>
      <CircularProgress aria-hidden size={32} />
    </div>
  );
}
