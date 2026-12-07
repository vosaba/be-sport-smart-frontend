import { Link as RouterLink, useLocation } from 'react-router-dom';

import { VhIcon } from '../../components/vh';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';
import { signInPath } from '../guest/guestLinks';

import { isActive, useProductNav } from './productNav';

/** Phone: five fixed bottom tabs. Scorecard, Standings, Growth, Combine, and Family (Profile with one athlete). */
export function PhoneTabBar({ pathname, one, guest = false }: { pathname: string; one: boolean; guest?: boolean }) {
  const { t } = useStaticTranslation();
  const { pathname: here } = useLocation();
  // Guests see "Sign in" in place of the fifth destination (page map): it comes back to this page afterwards.
  const last = guest
    ? { key: 'signIn', to: signInPath(here), icon: 'user' as const, label: t('shell.signIn'), patterns: [] as string[] }
    : one
      ? { key: 'profile', to: routes.family, icon: 'user' as const, label: t('shell.nav.profile'), patterns: [routes.family] }
      : { key: 'family', to: routes.family, icon: 'family' as const, label: t('shell.nav.family'), patterns: [routes.family] };
  const items = [
    ...useProductNav().map((n) => (n.key === 'combineDay' ? { ...n, label: t('shell.nav.combine') } : n)),
    last,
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
