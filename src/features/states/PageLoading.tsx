import { useStaticTranslation } from '../../hooks/UseTranslation';

import { PageSkeleton } from './PageSkeleton';

import './states.css';

/** A page that is waiting for the user check or the athlete list: the page skeleton (G6-C7), named "Loading". */
export function PageLoading() {
  const { t } = useStaticTranslation();
  return <PageSkeleton label={t('states.loading')} />;
}
