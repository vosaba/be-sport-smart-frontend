import { matchPath } from 'react-router-dom';

import type { VhIconName } from '../../components/vh';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';

export type NavItem = { key: string; to: string; icon: VhIconName; label: string; patterns: string[] };

/** The four product destinations (bar on desktop; with Family or Profile, the five bottom tabs on phones). */
export function useProductNav(): NavItem[] {
  const { t } = useStaticTranslation();
  return [
    { key: 'scorecard', to: routes.scorecard, icon: 'scorecard', label: t('shell.nav.scorecard'), patterns: [routes.scorecard] },
    { key: 'standings', to: routes.standings, icon: 'ranking', label: t('shell.nav.standings'), patterns: [routes.standings, routes.standingsSport] },
    { key: 'growth', to: routes.growth, icon: 'growth', label: t('shell.nav.growth'), patterns: [routes.growth] },
    { key: 'combineDay', to: routes.combineDay, icon: 'ticket', label: t('shell.nav.combineDay'), patterns: [routes.combineDay] },
  ];
}

export const isActive = (patterns: string[], pathname: string) =>
  patterns.some((path) => matchPath({ path, end: true }, pathname));
