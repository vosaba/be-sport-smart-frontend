import Button from '@mui/material/Button';
import useMediaQuery from '@mui/material/useMediaQuery';
import { Link as RouterLink, useLocation } from 'react-router-dom';

import { AnnouncerStrip } from '../../components/common/AnnouncerStrip';
import { VhIcon, type VhIconName } from '../../components/vh';
import { useAccountKind } from '../../hooks/useAccountKind';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';
import { isKnownPath } from '../../routing/knownPath';
import { useAthleteStore } from '../../stores/AthleteStore';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';
import { PHONE_QUERY } from '../shell/useShell';

import './states.css';

export interface NotFoundViewProps {
  /** The line under the title; default "The address is wrong, or the page has moved…" (G2 passes its own for an unknown sport). */
  text?: string;
  /** The heading level: h1 on the 404 page, h2 inside a page that has its own h1. */
  titleAs?: 'h1' | 'h2';
  /** Inside a page: a rounded card instead of the full-width band. */
  card?: boolean;
}

/** The current athlete's name; null while the list loads; undefined when the parent has no athlete yet. */
function useCurrentAthleteName(): string | null | undefined {
  return useAthleteStore((s) => {
    if (s.status !== 'ready') return null;
    if (s.athletes.length === 0) return undefined;
    return s.athletes.find((a) => a.id === s.selectedAthleteId)?.name ?? s.athletes[0].name;
  });
}

type Way = { to: string; label: string; icon: VhIconName };

/**
 * "This page didn't make the cut" (architect decision 5; the box's "didn't make the team" breaks the no-"team" rule)
 * with where to go next: a parent gets "Back to Mia's scorecard" (the current athlete; "Back to Family" with no
 * athlete yet) and "Standings"; a guest "Home" and "Standings"; staff "Home" (their landing). Reusable inside a page
 * in the Varsity Heritage scope (VhThemeProvider), e.g. G2's unknown sport.
 */
export function NotFoundView({ text, titleAs = 'h1', card = false }: NotFoundViewProps) {
  const Title = titleAs;
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const { t } = useStaticTranslation();
  const account = useAccountKind();
  const name = useCurrentAthleteName();

  const standings: Way = { to: routes.standings, label: t('states.notFound.standings'), icon: 'ranking' };
  const ways: Way[] = [];
  if (account === 'parent' && name === undefined) {
    ways.push({ to: routes.family, label: t('states.notFound.backToFamily'), icon: 'family' });
  } else if (account === 'parent') {
    ways.push({
      to: routes.scorecard,
      label: name ? t('states.notFound.backToScorecard', { name }) : t('states.notFound.backToScorecardNoName'),
      icon: 'scorecard',
    }, standings);
  } else if (account === 'staff') {
    ways.push({ to: routes.home, label: t('states.notFound.home'), icon: 'home' });
  } else {
    ways.push({ to: routes.home, label: t('states.notFound.home'), icon: 'home' }, standings);
  }

  return (
    <section className={card ? 'vh-nf vh-nf--card' : 'vh-nf'}>
      <div className="vh-nf__digits" aria-hidden="true"><b>4</b><b>0</b><b>4</b></div>
      <Title className="vh-nf__title">{t('states.notFound.title')}</Title>
      <p className="vh-nf__text">{text ?? t(phone ? 'states.notFound.textShort' : 'states.notFound.text')}</p>
      <nav className="vh-state__act" aria-label={t('states.notFound.actions')}>
        {ways.map((way, i) => (
          <Button key={way.to} component={RouterLink} to={way.to} variant={i === 0 ? 'contained' : 'outlined'}
            color={i === 0 ? 'gold' : 'primary'} startIcon={<VhIcon name={way.icon} />}>
            {way.label}
          </Button>
        ))}
      </nav>
    </section>
  );
}

/**
 * The 404 page on B3's catch-all route. Signed in, it sits inside the shell like any page; a guest gets it full screen
 * (MainLayout leaves the shell out for unknown addresses, isKnownPath), with the logo home and the announcer strip.
 */
export function NotFoundPage() {
  const account = useAccountKind();
  const { pathname } = useLocation();
  const { t } = useStaticTranslation();
  // A known route answered with the 404 (production builds, for pages not built yet) stays inside the shell.
  if (account === 'guest' && !isKnownPath(pathname)) {
    return (
      <VhThemeProvider className="vh-state vh-state--full">
        <header className="vh-state__bar">
          <RouterLink className="vh-state__logo" to={routes.home}>
            <img src="/assets/vh/logo-primary.svg" alt={t('shell.brand')} />
          </RouterLink>
          <nav className="vh-state__auth" aria-label={t('states.notFound.account')}>
            <Button component={RouterLink} to={routes.signIn} variant="outlined" color="primary" size="small">{t('states.notFound.signIn')}</Button>
            <Button component={RouterLink} to={routes.signUp} variant="contained" color="gold" size="small">{t('states.notFound.createAccount')}</Button>
          </nav>
        </header>
        <AnnouncerStrip />
        <main className="vh-state__in--main">
          <NotFoundView />
        </main>
      </VhThemeProvider>
    );
  }
  return (
    <VhThemeProvider className="vh-state vh-state--band">
      <NotFoundView />
    </VhThemeProvider>
  );
}
