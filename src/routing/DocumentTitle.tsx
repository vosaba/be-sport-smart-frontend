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
    // The public sport page (G2-C6) names its own title ("Volleyball · Be Sport Smart").
    if (name === 'SportPage') return;
    const brand = t('common.brand');
    const page = t(`routeTitles.${name}`, { defaultValue: '' });
    // The landing keeps its search title; the other pages are "Page · Be Sport Smart".
    if (name === 'Home') document.title = t('guest.landing.documentTitle', { defaultValue: brand });
    else document.title = page && page !== brand ? `${page} · ${brand}` : brand;
  }, [name, t]);

  return null;
}
