import { Link as RouterLink } from 'react-router-dom';

import { VhIcon } from '../../components/vh';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';

import { isActive, useProductNav } from './productNav';

/** Phone: five fixed bottom tabs. Scorecard, Standings, Growth, Combine, and Family (Profile with one athlete). */
export function PhoneTabBar({ pathname, one }: { pathname: string; one: boolean }) {
  const { t } = useStaticTranslation();
  const items = [
    ...useProductNav().map((n) => (n.key === 'combineDay' ? { ...n, label: t('shell.nav.combine') } : n)),
    one
      ? { key: 'profile', to: routes.family, icon: 'user' as const, label: t('shell.nav.profile'), patterns: [routes.family] }
      : { key: 'family', to: routes.family, icon: 'family' as const, label: t('shell.nav.family'), patterns: [routes.family] },
  ];
  return (
    <nav className="shell-tabbar" aria-label={t('shell.productNav')}>
      {items.map((n) => {
        const on = isActive(n.patterns, pathname);
        return (
          <RouterLink key={n.key} to={n.to} className={on ? 'on' : undefined} aria-current={on ? 'page' : undefined}>
            <VhIcon name={n.icon} />{n.label}
          </RouterLink>
        );
      })}
    </nav>
  );
}
