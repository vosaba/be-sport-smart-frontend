// The shared frame of Terms and Privacy (G6-C2; design p13 A "Terms and Privacy"): a slim bar with the logo (to `/`) and
// "Sign in" for a signed-out visitor, a plain-words summary first, the full text after, the date and a contact line.
// Every sentence is a placeholder (keys marked PLACEHOLDER) until the real text is written and reviewed.
import Button from '@mui/material/Button';
import * as React from 'react';
import { Link as RouterLink } from 'react-router-dom';

import { PlaceholderTag } from '../../features/auth/AuthParts';
import { useAccountKind } from '../../hooks/useAccountKind';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';

import '../../features/auth/auth.css';

export function LegalPage({ kind }: { kind: 'terms' | 'privacy' }): React.JSX.Element {
  const { t } = useStaticTranslation();
  const account = useAccountKind();
  const summary = t(`legal.${kind}.PLACEHOLDER_summary`, { returnObjects: true }) as unknown;
  const bullets = Array.isArray(summary) ? (summary as string[]) : [];
  return (
    <VhThemeProvider className="lg-page">
      <header className="lg-bar">
        {/* The full logo from 760 px; on a phone the crest alone, as the design draws it (only one is ever shown). */}
        <RouterLink className="lg-logo" to={routes.home} title={t('legal.logoTitle')}>
          <img className="lg-logo__full" src="/assets/vh/logo-primary.svg" alt={`${t('auth.common.brand')}, ${t('legal.logoTitle')}`} />
          <img className="lg-logo__mark" src="/assets/vh/logo-mark.svg" alt="" />
        </RouterLink>
        <span className="lg-sp" />
        {account === 'guest' && (
          <Button component={RouterLink} to={routes.signIn} size="small" variant="outlined">{t('legal.signIn')}</Button>
        )}
      </header>
      <main className="lg">
        <div className="lg-h">
          <h1>{t(`legal.${kind}.title`)}</h1>
          <p>{t('legal.updatedOn', { date: t('legal.PLACEHOLDER_updated') })} <PlaceholderTag /></p>
        </div>
        <section className="lg-sum" aria-labelledby={`${kind}-sum`}>
          <h2 id={`${kind}-sum`}>{t('legal.summaryTitle')}</h2>
          <ul>{bullets.map((line) => <li key={line}>{line}</li>)}</ul>
        </section>
        <section className="lg-full" aria-labelledby={`${kind}-full`}>
          <h2 id={`${kind}-full`}>{t('legal.fullTitle')}</h2>
          <p className="lg-ph">{t(`legal.${kind}.PLACEHOLDER_body`)}</p>
          <p className="lg-c">
            {t('legal.contact')} <a className="au-lk vh-hit" href={`mailto:${t('legal.PLACEHOLDER_contact')}`}>{t('legal.PLACEHOLDER_contact')}</a> <PlaceholderTag />
          </p>
        </section>
      </main>
    </VhThemeProvider>
  );
}
