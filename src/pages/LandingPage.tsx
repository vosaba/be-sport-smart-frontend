import Button from '@mui/material/Button';
import useMediaQuery from '@mui/material/useMediaQuery';
import { type ReactNode, useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';

import { GuestDialog } from '../components/guest/GuestDialog';
import { AthleteAvatar, VhIcon, type VhIconName } from '../components/vh';
import { numberWord } from '../domain/numberWords';
import { PlaceholderTag } from '../features/auth/AuthParts';
import { clearGuestCard } from '../features/guest/clearCard';
import { GuestHosts } from '../features/guest/GuestHosts';
import { signInPath, signUpPath } from '../features/guest/guestLinks';
import { PHONE_QUERY } from '../features/shell/useShell';
import { useStaticTranslation } from '../hooks/UseTranslation';
import { routes } from '../routes';
import { useGuestCardStore } from '../stores/GuestCardStore';
import { useMeasuresStore } from '../stores/MeasuresStore';
import { useSportCatalog } from '../stores/SportCatalogStore';
import { athleteColourNames } from '../theme/vh/tokens';
import { VhThemeProvider } from '../theme/vh/VhThemeProvider';

import './landing.css';

const upperFirst = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

function Step({ n, icon, title, text, facility = false }: { n: number; icon: VhIconName; title: string; text: string; facility?: boolean }) {
  return (
    <li className={facility ? 'ln-step ln-step--fac' : 'ln-step'}>
      <b aria-hidden="true">{n}</b>
      <VhIcon name={icon} className="ln-step__ico" />
      <div><h3>{title}</h3><p>{text}</p></div>
    </li>
  );
}

/** What a guest with a card on this device sees in the start card ("Continue Mia's card", "Start over"). */
function ReturningCard({ onContinue, onStartOver }: { onContinue: () => void; onStartOver: () => void }) {
  const { t } = useStaticTranslation();
  const name = useGuestCardStore((s) => s.name);
  const values = useGuestCardStore((s) => s.values);
  const boxes = Object.values(values).filter((v) => v.value !== undefined && v.value !== '').length;
  return (
    <>
      <span className="ln-k">{t('guest.landing.welcomeBack')}</span>
      <div className="ln-ret">
        {name ? <AthleteAvatar name={name} colour={athleteColourNames[0]} size="lg" /> : <VhIcon name="scorecard" size={28} />}
        <div>
          <b>{name ? t('guest.landing.returnTitle', { name }) : t('guest.landing.returnTitleNoName')}</b>
          <span>{t('guest.landing.returnKept', { count: boxes })}</span>
        </div>
      </div>
      <Button variant="contained" color="gold" size="large" fullWidth className="ln-cta" endIcon={<VhIcon name="arrow-right" />} onClick={onContinue}>
        {name ? t('guest.landing.continue', { name }) : t('guest.landing.continueNoName')}
      </Button>
      <p className="ln-s">
        <button type="button" className="ln-linkbtn" onClick={onStartOver}><VhIcon name="reschedule" size={16} />{t('guest.landing.startOver')}</button>
        {' '}<span className="ln-muted">{t('guest.landing.startOverNote')}</span>
      </p>
    </>
  );
}

/**
 * The landing for a guest at `/` (G6-C4; picked design p12 A): the promise, one gold button ("no account needed") and one
 * line on what happens to a child's data, "For families", and three steps. It draws its own bar (the app shell is for
 * pages with a card). A guest with a card sees "Continue Mia's card" and a quiet "Start over". Signed-in visitors never
 * get here: `/` sends them to their page (routing/guards.tsx).
 */
export function LandingPage() {
  const { t } = useStaticTranslation();
  const navigate = useNavigate();
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const { total } = useSportCatalog(true);
  const measures = useMeasuresStore((s) => s.measures);
  const measuresStatus = useMeasuresStore((s) => s.status);
  const name = useGuestCardStore((s) => s.name);
  const hasCard = useGuestCardStore((s) => s.hasCard());
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (measuresStatus === 'idle') useMeasuresStore.getState().ensureLoaded().catch(() => undefined);
  }, [measuresStatus]);

  const start = () => {
    // A card with nothing in it asks "Who are you measuring?" again, even when the sheet was skipped once.
    if (!hasCard) useGuestCardStore.getState().askWelcomeAgain();
    navigate(routes.scorecard);
  };
  const startOver = () => {
    clearGuestCard();
    useGuestCardStore.getState().askWelcomeAgain();
    setConfirm(false);
  };

  const sports = total ?? null;
  const lede = sports !== null ? t('guest.landing.lede', { total: sports }) : t('guest.landing.ledeNoCount');
  const step2 = sports !== null ? t('guest.landing.step2Text', { total: sports }) : t('guest.landing.step2TextNoCount');
  const step1 = measures.length > 0
    ? t('guest.landing.step1Text', { boxes: upperFirst(numberWord(measures.length, t as never)) })
    : t('guest.landing.step1TextNoCount');

  const legal: ReactNode = (
    <>
      <RouterLink className="ln-lk" to={routes.terms}>{t('legal.terms.title')}</RouterLink>
      <RouterLink className="ln-lk" to={routes.privacy}>{t('legal.privacy.title')}</RouterLink>
      <PlaceholderTag />
    </>
  );

  return (
    <>
      <VhThemeProvider className="ln-scope">
      <div className="ln">
        <header className="ln-bar">
          <RouterLink className="ln-logo" to={routes.home} aria-current="page" title={t('shell.logoTitleGuest')}>
            <img src={phone ? '/assets/vh/logo-mark.svg' : '/assets/vh/logo-primary.svg'} alt={t('shell.brand')} />
          </RouterLink>
          <nav className="ln-nav" aria-label={t('guest.landing.siteNav')}>
            <a href="#how">{t('guest.landing.howItWorks')}</a>
            <RouterLink to={routes.combineDay}><VhIcon name="ticket" />{t('guest.landing.combineDay')}</RouterLink>
          </nav>
          <span className="ln-sp" />
          <Button component={RouterLink} to={signInPath(null)} className="ln-signin">{t('shell.signIn')}</Button>
          <Button component={RouterLink} to={signUpPath(null)} variant="contained" color="primary" className="ln-signup">{t('shell.createAccount')}</Button>
        </header>

        <main className="ln-main">
          <div className="ln-hero">
            <div className="ln-l">
              <span className="ln-kick">{t('guest.landing.kicker')}</span>
              <h1>{t('guest.landing.title')}</h1>
              <p className="ln-lede">{lede}</p>
              <img src="/assets/vh/hero-gym.svg" alt={t('guest.landing.heroAlt')} width={900} height={535} />
            </div>

            <section className="ln-start" aria-label={t('guest.landing.startKicker')} data-testid="landing-start">
              {hasCard ? (
                <ReturningCard onContinue={() => navigate(routes.scorecard)} onStartOver={() => setConfirm(true)} />
              ) : (
                <>
                  <span className="ln-k">{t('guest.landing.startKicker')}</span>
                  <Button variant="contained" color="gold" size="large" fullWidth className="ln-cta" startIcon={<VhIcon name="scorecard" />}
                    endIcon={<VhIcon name="arrow-right" />} onClick={start}>
                    {t('guest.landing.start')}
                  </Button>
                  <p className="ln-s">{t('guest.landing.noAccount')}</p>
                </>
              )}
              <p className="ln-priv">
                <VhIcon name="shield" />
                <span>
                  {t('guest.landing.privacy')}{' '}
                  <RouterLink className="ln-lk ln-lk--on" to={routes.privacy}>{t('guest.landing.privacyLink')}</RouterLink>{' '}
                  <PlaceholderTag />
                </span>
              </p>
            </section>

            <section id="how" className="ln-how" tabIndex={-1} aria-labelledby="ln-how-h">
              <h2 id="ln-how-h" className="ln-sr">{t('guest.landing.stepsTitle')}</h2>
              <ol className="ln-steps">
                <Step n={1} icon="scorecard" title={t('guest.landing.step1Title')} text={step1} />
                <Step n={2} icon="ranking" title={t('guest.landing.step2Title')} text={step2} />
                <Step n={3} icon="ticket" title={t('guest.landing.step3Title')} text={t('guest.landing.step3Text')} facility />
              </ol>
            </section>

            <aside className="ln-fam">
              <VhIcon name="family" size={30} />
              <div><b>{t('guest.landing.familiesTitle')}</b><span>{t('guest.landing.familiesText')}</span></div>
            </aside>
          </div>
        </main>

        <footer className="ln-foot" aria-label={t('guest.landing.legalNav')}>
          <span className="ln-copy">{t('guest.landing.copyright')}</span>
          {legal}
        </footer>
      </div>

      {confirm && (
        <GuestDialog title={t('guest.landing.confirmTitle')} icon="reschedule" phone={phone} closeLabel={t('guest.welcome.close')}
          onClose={() => setConfirm(false)} testId="start-over-confirm"
          actions={(
            <>
              <Button variant="contained" color="primary" onClick={startOver}>{t('guest.landing.confirmYes')}</Button>
              <Button onClick={() => setConfirm(false)}>{t('guest.landing.confirmNo')}</Button>
            </>
          )}>
          <p>{name ? t('guest.landing.confirmText', { name }) : t('guest.landing.confirmTextNoName')}</p>
        </GuestDialog>
      )}
      </VhThemeProvider>
      {/* The "Card cleared. Undo" toast and the welcome sheet live here too, so Start over can be undone. */}
      <GuestHosts phone={phone} />
    </>
  );
}
