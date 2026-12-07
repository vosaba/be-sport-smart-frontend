// Sign in (G6-C2; design p13 A, box 12). Replaces today's form (whose lint error, the import order of its icons,
// goes with it). Errors are mapped to short sentences: the server's own text is never shown.
import Button from '@mui/material/Button';
import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';

import { pronounsFor } from '../../domain/pronouns';
import { type AuthError, toAuthError } from '../../features/auth/authErrors';
import { runAfterSignIn, useGuestCardSummary } from '../../features/auth/authExtensions';
import { AuthIcon } from '../../features/auth/authIcons';
import { Field, LegalLinks, Notice, PasswordInput, ProviderButtons } from '../../features/auth/AuthParts';
import { ErrorNotice } from '../../features/auth/ErrorNotice';
import { looksLikeEmail } from '../../features/auth/maskEmail';
import { signInWithProvider } from '../../features/auth/providers';
import { usePending } from '../../features/auth/useAuthForm';
import { useIntent, useLeaveWhenSignedIn, useNext, wayInLink } from '../../features/auth/useAuthTarget';
import { clearReturnTo } from '../../helpers/returnPath';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';
import { useUserStore } from '../../stores/UserStore';

type Errors = { email?: string; password?: string };

export function SignInForm(): React.JSX.Element {
  const { t } = useStaticTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = useNext();
  const intent = useIntent();
  const guestCard = useGuestCardSummary();
  const { pending, run } = usePending();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<AuthError | null>(null);
  const [leaving, setLeaving] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  useLeaveWhenSignedIn(pending || leaving);
  // A path kept for a provider sign-in that was never finished must not catch a later email sign-in.
  useEffect(() => clearReturnTo(), []);

  const reason = params.get('reason');
  const providerFailed = params.get('error') === 'provider';

  const attempt = () => {
    const found: Errors = {};
    if (!email.trim()) found.email = t('auth.common.errors.emailRequired');
    else if (!looksLikeEmail(email)) found.email = t('auth.common.errors.emailInvalid');
    if (!password) found.password = t('auth.common.errors.passwordRequired');
    setErrors(found);
    setFailure(null);
    if (found.email) return void emailRef.current?.focus();
    if (found.password) return void passwordRef.current?.focus();
    void run(async () => {
      try {
        await useUserStore.getState().signIn(undefined, email.trim(), password);
      } catch (error) {
        setFailure(toAuthError(error));
        return;
      }
      setLeaving(true);
      const handled = await runAfterSignIn({ next, intent, navigate });
      if (!handled) navigate(next ?? routes.home, { replace: true });
    });
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    attempt();
  };

  const provider = (name: 'google' | 'github') => signInWithProvider(name, next, intent);

  let notice: React.ReactNode = null;
  if (failure) {
    notice = (
      <ErrorNotice error={failure} onRetry={attempt}
        own={{ wrongPair: (<><b>{t('auth.signIn.wrongPairTitle')}</b> {t('auth.signIn.wrongPairText')}</>) }} />
    );
  } else if (providerFailed) {
    notice = <Notice tone="gold" icon="info"><b>{t('auth.signIn.providerTitle')}</b> {t('auth.signIn.providerText')}</Notice>;
  } else if (reason === 'expired') {
    notice = <Notice tone="gold" icon="clock"><b>{t('auth.signIn.expiredTitle')}</b> {t('auth.signIn.expiredText')}</Notice>;
  } else if (reason === 'signed-out') {
    notice = <Notice tone="green" icon="check">{t('auth.signIn.signedOut')}</Notice>;
  }

  return (
    <div className="au-f">
      <h1>{t('auth.signIn.title')}</h1>
      {guestCard && guestCard.name.trim() !== '' && (
        <Notice tone="green" icon="saved" className="au-notice--phone">
          <b>{t('auth.brand.saved', { name: guestCard.name })}</b> {t('auth.brand.savedMore', { possessive: pronounsFor(guestCard.gender).possessive })}
        </Notice>
      )}
      {notice}
      <form onSubmit={submit} noValidate aria-label={t('auth.signIn.title')}>
        <Field label={t('auth.common.email')} error={errors.email}>
          {({ id, describedBy, invalid }) => (
            <input id={id} ref={emailRef} className={invalid ? 'au-input au-input--err' : 'au-input'} type="email" name="email" autoComplete="username"
              inputMode="email" placeholder={t('auth.common.emailPlaceholder')} value={email} onChange={(e) => setEmail(e.target.value)}
              aria-invalid={invalid || undefined} aria-describedby={describedBy} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          )}
        </Field>
        <Field label={t('auth.common.password')} error={errors.password}>
          {({ id, describedBy, invalid }) => (
            <PasswordInput id={id} inputRef={passwordRef} name="password" value={password} onChange={setPassword} describedBy={describedBy}
              invalid={invalid} autoComplete="current-password" />
          )}
        </Field>
        <div className="au-row">
          <RouterLink className="au-lk vh-hit" to={routes.forgotPassword}>{t('auth.signIn.forgot')}</RouterLink>
        </div>
        <Button type="submit" variant="contained" color="primary" className="au-btn" disabled={pending} aria-busy={pending}>
          {pending ? (<><AuthIcon name="hourglass" />{t('auth.signIn.pending')}</>) : t('auth.signIn.submit')}
        </Button>
      </form>
      <ProviderButtons onProvider={provider} disabled={pending} />
      <p className="au-alt">
        {t('auth.signIn.newHere')}
        <RouterLink className="au-lk vh-hit" to={wayInLink(routes.signUp, next, intent)}>{t('auth.signIn.create')}</RouterLink>
      </p>
      <LegalLinks />
    </div>
  );
}
