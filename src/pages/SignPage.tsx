// The frame of the way-in pages (G6-C2; picked design p13 option A): no app shell. Desktop: the navy brand panel on the
// left (logo, a headline, the gym illustration, the SMART patches) and the form on the right. Phone: the logo, then the
// form. When a guest card with a name exists the panel says "Your card is saved for Ava" (G6-C3 registers the card).
import * as React from 'react';
import { Link as RouterLink } from 'react-router-dom';

import { LetterPatches, VhIcon } from '../components/vh';
import { pronounsFor } from '../domain/pronouns';
import { useGuestCardSummary } from '../features/auth/authExtensions';
import { useStaticTranslation } from '../hooks/UseTranslation';
import { routes } from '../routes';
import { VhThemeProvider } from '../theme/vh/VhThemeProvider';

import '../features/auth/auth.css';

export type SignPageKind = 'signIn' | 'signUp' | 'forgot';

export interface SignPageProps {
  children: React.ReactNode;
  /** Which page: the headline on the brand panel follows it. */
  kind?: SignPageKind;
}

const PATCHES = { S: 'earned', M: 'earned', A: 'earned', R: 'earned', T: 'earned' } as const;

export const SignPage = ({ children, kind = 'signIn' }: SignPageProps): React.JSX.Element => {
  const { t } = useStaticTranslation();
  const card = useGuestCardSummary();
  const hasCard = card !== null && card.name.trim() !== '';
  const headline = hasCard ? t('auth.brand.savedHeading') : kind === 'signUp' ? t('auth.brand.welcome') : t('auth.brand.welcomeBack');
  const possessive = pronounsFor(card?.gender).possessive;
  return (
    <VhThemeProvider className="au-scope">
      <div className="au">
        <aside className="au-brand" data-testid="brand-panel">
          <img className="au-brand__logo" src="/assets/vh/logo-on-dark.svg" alt={t('auth.common.brand')} width={190} height={85} />
          <p className="au-brand__h">{headline}</p>
          {hasCard ? (
            <p className="au-saved" data-testid="saved-card">
              <VhIcon name="saved" size={22} />
              <span>
                <b>{t('auth.brand.saved', { name: card.name })}</b> {t('auth.brand.savedMore', { possessive })}
              </span>
            </p>
          ) : (
            <p className="au-brand__tag">{t('auth.brand.tag')}</p>
          )}
          <img className="au-brand__art" src="/assets/vh/hero-gym.svg" alt={t('auth.common.brandImageAlt')} loading="lazy" width={560} height={330} />
          <div className="au-brand__patches" aria-hidden="true">
            <LetterPatches states={PATCHES} size="sm" label={t('auth.brand.patches')} />
          </div>
        </aside>
        <main className="au-side">
          <RouterLink className="au-home" to={routes.home}>
            <VhIcon name="arrow-left" size={16} />
            {t('auth.common.home')}
          </RouterLink>
          <RouterLink className="au-mlogo vh-hit" to={routes.home} title={t('auth.common.homeLabel')}>
            <img src="/assets/vh/logo-primary.svg" alt={`${t('auth.common.brand')}, ${t('auth.common.homeLabel')}`} />
          </RouterLink>
          {children}
        </main>
      </div>
    </VhThemeProvider>
  );
};
