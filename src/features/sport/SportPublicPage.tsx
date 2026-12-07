import Button from '@mui/material/Button';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, Link as RouterLink, useParams } from 'react-router-dom';

import { Badge, EmptyState, SportPatch, VhIcon } from '../../components/vh';
import { DynamicNamespace } from '../../constants/LocalizationConstants';
import { isProfileMeasure } from '../../domain/measures';
import type { CatalogueEntry } from '../../domain/sports/catalogue';
import type { Translate } from '../../domain/translate';
import { useAccountKind } from '../../hooks/useAccountKind';
import { useMeasureHelpers } from '../../hooks/useMeasureHelpers';
import { useSportName } from '../../hooks/useSportName';
import { useDynamicTranslation, useStaticTranslation } from '../../hooks/UseTranslation';
import { paths, routes } from '../../routes';
import { useSportProfiles } from '../../stores/SportCatalogStore';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';
import { HowToDialog } from '../scorecard/HowToDialog';
import { NotFoundPage } from '../states/NotFoundPage';
import { announceFailure, clearServerError } from '../states/serverErrorStrip';

import { usesModel } from './sportDetailModel';
import { sportDocument } from './sportDocument';
import { spText } from './sportPageCopy';
import { sportPageIntro } from './sportPageModel';
import { SportUses } from './SportUses';
import { hasHowTo, useHowToFor } from './useHowToFor';

import '../scorecard/entrySlip.css';
import './sportDetail.css';
import './sportPage.css';

const FAILURE_SOURCE = 'sport-page';

/**
 * `/sports/:sport` (G2-C6): a page about one sport that anyone can open, signed in or not: what the sport is, what it
 * asks for, its positions and how to measure at home. No child, no card, no ranking: it never calls
 * useCurrentAthlete(), reads the athlete store or an athlete command. Data: the catalogue with its profiles, the
 * measure list and the translations, all open to a guest. A position's address goes to its sport; an unknown one is
 * the 404 page.
 */
export function SportPublicPage() {
  const { sport: slug = '' } = useParams();
  const { t: ts } = useStaticTranslation();
  const t: Translate = useCallback((key, options) => ts(key, options ?? {}) as string, [ts]);
  const profiles = useSportProfiles();
  const helpers = useMeasureHelpers();
  const entry = profiles.bySlug(slug);
  const { sportName } = useSportName();
  const brand = ts('common.brand');
  const intro = useIntro(entry);

  const name = entry ? sportName(entry.sport.key) : null;
  // The page's own title and description (DocumentTitle leaves this route to it).
  useSportDocument(
    name ? spText('documentTitle', t, { sport: name, brand }) : ts('routeTitles.SportPage', { defaultValue: '' }) + ` · ${brand}`,
    intro.text,
  );

  // The catalogue or the measure list failed: the strip says so, with Retry; the page shows what it has.
  const catalogueFailed = profiles.catalogue === null && profiles.error !== null;
  const measuresFailed = helpers.status === 'error';
  const failure = catalogueFailed ? profiles.error : measuresFailed ? helpers.error : null;
  const retryRef = useRef<() => void>(() => undefined);
  retryRef.current = () => {
    if (catalogueFailed) profiles.retry();
    if (measuresFailed) helpers.retry();
  };
  const lead = spText('failed', t);
  useEffect(() => {
    if (!failure) return undefined;
    announceFailure(failure, { source: FAILURE_SOURCE, lead, retry: () => retryRef.current() }, t);
    return () => clearServerError(FAILURE_SOURCE);
  }, [failure, lead, t]);

  if (profiles.catalogue !== null && !entry) return <NotFoundPage />;
  if (entry?.position) return <Navigate to={paths.sport(entry.sport.slug)} replace />;

  return (
    <VhThemeProvider className="sp-page">
      {entry && name ? (
        <SportView entry={entry} name={name} intro={intro.text} />
      ) : catalogueFailed ? (
        <div className="sp-pad">
          <EmptyState titleAs="h1" title={spText('failedTitle', t)} text={spText('failedText', t)}
            action={<Button variant="contained" color="gold" onClick={() => profiles.retry()}>{spText('retry', t)}</Button>} />
        </div>
      ) : (
        <div className="sp-pad">
          <div className="sd sd--public sp-loading" role="status" aria-busy="true">
            <span className="sd-sr">{ts('states.loading')}</span>
            <span className="sd-skel sp-loading__head" aria-hidden="true" />
            {[0, 1, 2].map((i) => <span key={i} className="sd-skel" aria-hidden="true" />)}
          </div>
        </div>
      )}
    </VhThemeProvider>
  );
}

/** The sport's description from the runtime translations, else the generated sentence. */
function useIntro(entry: CatalogueEntry | null) {
  const { t: td, i18n } = useDynamicTranslation();
  const { t: ts } = useStaticTranslation();
  const { sportName, positionName } = useSportName();
  return useMemo(() => {
    if (!entry) return { text: '', own: false };
    const key = entry.sport.key;
    const lookup = (k: string) => (i18n.exists(`sports.${k}.description`, { ns: DynamicNamespace })
      ? td(`sports.${k}.description`, { ns: DynamicNamespace, defaultValue: '' }).trim() : '');
    const t: Translate = (k, o) => ts(k, o ?? {}) as string;
    return sportPageIntro({
      sport: sportName(key), description: lookup(key), positions: entry.sport.positions.map((p) => positionName(p.key)), t,
    });
  }, [entry, td, i18n, ts, sportName, positionName]);
}

/** document.title and the meta description, put back when the page goes away. */
function useSportDocument(title: string, description: string) {
  useEffect(() => sportDocument(title, description), [title, description]);
}

interface SportViewProps {
  entry: CatalogueEntry;
  name: string;
  intro: string;
}

function SportView({ entry, name, intro }: SportViewProps) {
  const { t: ts } = useStaticTranslation();
  const t: Translate = useCallback((key, options) => ts(key, options ?? {}) as string, [ts]);
  const { t: td, i18n } = useDynamicTranslation();
  const { positionName } = useSportName();
  const profiles = useSportProfiles();
  const helpers = useMeasureHelpers();
  const howToFor = useHowToFor();
  const account = useAccountKind();
  const [howTo, setHowTo] = useState<string | null>(null);
  const key = entry.sport.key;
  const slug = entry.sport.slug;

  const atFacility = useMemo(() => new Set(helpers.measures.filter((m) => m.atFacility).map((m) => m.name)), [helpers.measures]);
  const uses = usesModel({
    uses: profiles.usesFor(key), profilesReady: profiles.profilesReady, requires: profiles.requiresFor(key),
    notUsed: profiles.notUsedFor(key), measures: helpers.measures,
  });
  const positionText = (positionKey: string): string => (i18n.exists(`sports.${positionKey}.description`, { ns: DynamicNamespace })
    ? td(`sports.${positionKey}.description`, { ns: DynamicNamespace, defaultValue: '' }).trim() : '');

  // A new sport page starts at the top.
  useEffect(() => { window.scrollTo?.(0, 0); }, [slug]);

  const openHowTo = howTo === null ? null : howToFor(howTo, helpers.label(howTo));
  const rowExtra = (measure: string) => {
    if (atFacility.has(measure)) return <span className="sp-coach"><Badge kind="facility">{spText('coach', t)}</Badge></span>;
    if (isProfileMeasure(measure) || !hasHowTo(howToFor(measure, helpers.label(measure)))) return null;
    return (
      <button type="button" className="sd-lk sp-how vh-hit" aria-label={spText('howToLabel', t, { measure: helpers.label(measure) })}
        onClick={() => setHowTo(measure)}>
        <VhIcon name="video" />{spText('howTo', t)}
      </button>
    );
  };

  const positions = entry.sport.positions;
  const cta = account === 'guest' ? 'start' : account === 'parent' ? 'open' : null;

  return (
    <div className="sp-pad">
      <article className="sd sd--public" aria-labelledby="sp-title">
        <header className="sd-head sp-head">
          <SportPatch sport={key} size="xl" />
          <div className="sd-head__txt">
            <div className="sd-k">{spText('kicker', t)}</div>
            <h1 id="sp-title">{name}</h1>
            {intro && <p className="sp-intro">{intro}</p>}
          </div>
        </header>
        <SportUses model={uses} label={helpers.label} icon={helpers.icon} rowExtra={rowExtra}
          heading={spText('usesHeading', t, { sport: name })} headingAs="h2" t={t} />
        {positions.length > 0 && (
          <section className="sd-sec">
            <h2 className="sp-h">{spText('positions', t)}</h2>
            <ul className="sp-pos">
              {positions.map((p) => {
                const text = positionText(p.key);
                return (
                  <li key={p.key}>
                    <b>{positionName(p.key)}</b>
                    {text && <p>{text}</p>}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {cta && (
          <section className="sd-sec sp-cta">
            <p>{spText(cta === 'start' ? 'startText' : 'openText', t, { sport: name })}</p>
            <Button component={RouterLink} to={cta === 'start' ? routes.scorecard : paths.standingsSport(slug)}
              variant="contained" color="gold" startIcon={<VhIcon name={cta === 'start' ? 'scorecard' : 'ranking'} />}>
              {spText(cta, t)}
            </Button>
          </section>
        )}
      </article>
      {openHowTo && howTo && (
        <HowToDialog open onClose={() => setHowTo(null)} howTo={openHowTo} label={helpers.label(howTo)} playNow={false} withPicture t={t} />
      )}
    </div>
  );
}
