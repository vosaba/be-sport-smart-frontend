import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

import { useStaticTranslation } from '../hooks/UseTranslation';

import { routeNameFor } from './routeNames';

/** Sets document.title from the route name: "Standings · Be Sport Smart". Never an athlete's name. */
export function DocumentTitle() {
  const { pathname } = useLocation();
  const { t } = useStaticTranslation();
  const name = routeNameFor(pathname);

  useEffect(() => {
    const brand = t('common.brand');
    const page = t(`routeTitles.${name}`, { defaultValue: '' });
    document.title = page && page !== brand ? `${page} · ${brand}` : brand;
  }, [name, t]);

  return null;
}
