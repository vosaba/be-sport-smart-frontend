import { useStaticTranslation } from '../hooks/UseTranslation';
import { useCurrentAthlete } from '../stores/athleteSource';
import { VhThemeProvider } from '../theme/vh/VhThemeProvider';

import '../features/states/states.css';

export interface ComingSoonProps {
  /** The route name (routeNames.ts), used for the i18n page name. */
  page: string;
  /** The chunk that builds the page, e.g. "G2". */
  chunk: string;
  /** Athlete pages also say whose page it is, so `?a=` and the selection can be checked before G1. */
  athletePage?: boolean;
  /** Smaller, above today's page (the Scorecard keeps showing today's EvaluationDashboard). */
  inline?: boolean;
}

/** The placeholder of a page not built yet. Rendered only in development builds (MainRoutes). */
export function ComingSoon({ page, chunk, athletePage = false, inline = false }: ComingSoonProps) {
  const { t } = useStaticTranslation();
  const source = useCurrentAthlete();
  const name = t(`devPlaceholder.pages.${page}`, { defaultValue: page });
  return (
    <VhThemeProvider>
      <section className={inline ? 'vh-soon vh-soon--inline' : 'vh-soon'} data-testid="coming-soon" data-page={page}>
        <h1>{t('devPlaceholder.title', { page: name })}</h1>
        <p>{t(inline ? 'devPlaceholder.textInline' : 'devPlaceholder.text', { chunk })}</p>
        {athletePage && source.kind === 'signedIn' && (
          <p data-testid="current-athlete" data-athlete-id={source.athleteId ?? ''}>
            {source.athlete?.name
              ? t('devPlaceholder.showing', { name: source.athlete.name })
              : t('devPlaceholder.noAthlete')}
          </p>
        )}
      </section>
    </VhThemeProvider>
  );
}
