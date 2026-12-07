// Create account (G6-C2; design p13 A). Email, password with a live checklist and the consent line; no first or last
// name (they were never sent). Done → the parent is signed in straight away (signUp, then signIn: no "Account created"
// message and no second sign-in form), and then G6-C4's guest-card import runs through `registerAfterSignUp`, or the
// parent goes to `/`, where B3b's landing redirect opens Family's "Name your first athlete".
import Button from '@mui/material/Button';
import * as React from 'react';
import { useId, useRef, useState } from 'react';
import { Trans } from 'react-i18next';
import { Link as RouterLink, useNavigate } from 'react-router-dom';

import { pronounsFor } from '../../domain/pronouns';
import { type AuthError, toAuthError } from '../../features/auth/authErrors';
import { runAfterSignUp, useGuestCardSummary } from '../../features/auth/authExtensions';
import { AuthIcon } from '../../features/auth/authIcons';
import { ConsentCheck, Field, Notice, PasswordChecklist, PasswordInput, ProviderButtons } from '../../features/auth/AuthParts';
import { ErrorNotice } from '../../features/auth/ErrorNotice';
import { looksLikeEmail } from '../../features/auth/maskEmail';
import { passwordMeetsRules } from '../../features/auth/passwordRules';
import { signInWithProvider } from '../../features/auth/providers';
import { usePending } from '../../features/auth/useAuthForm';
import { useIntent, useLeaveWhenSignedIn, useNext, wayInLink } from '../../features/auth/useAuthTarget';
import { clearReturnTo } from '../../helpers/returnPath';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';
import { useUserStore } from '../../stores/UserStore';

type Errors = { email?: string; password?: string; consent?: string };
type Failure = AuthError | { kind: 'signInFailed' };

export function SignUpForm(): React.JSX.Element {
  const { t } = useStaticTranslation();
  const navigate = useNavigate();
  const next = useNext();
  const intent = useIntent();
  const guestCard = useGuestCardSummary();
  const { pending, run } = usePending();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<Failure | null>(null);
  const [leaving, setLeaving] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const consentId = useId();
  const rulesId = useId();

  useLeaveWhenSignedIn(pending || leaving || failure?.kind === 'signInFailed');
  useReturnToCleared();

  const attempt = () => {
    const found: Errors = {};
    if (!email.trim()) found.email = t('auth.common.errors.emailRequired');
    else if (!looksLikeEmail(email)) found.email = t('auth.common.errors.emailInvalid');
    if (!password) found.password = t('auth.common.errors.passwordRequired');
    else if (!passwordMeetsRules(password)) found.password = t('auth.signUp.passwordRules');
    if (!agreed) found.consent = t('auth.signUp.consentRequired');
    setErrors(found);
    setFailure(null);
    if (found.email) return void emailRef.current?.focus();
    if (found.password) return void passwordRef.current?.focus();
    if (found.consent) return void document.getElementById(consentId)?.focus();
    void run(async () => {
      const address = email.trim();
      try {
        await useUserStore.getState().signUp(undefined, address, password);
      } catch (error) {
        const failed = toAuthError(error);
        if (failed.kind === 'invalid' && failed.details?.length) {
          setErrors({ password: t('auth.signUp.passwordRules') });
          passwordRef.current?.focus();
        } else if (failed.kind === 'invalid') {
          setErrors({ email: t('auth.common.errors.emailInvalid') });
          emailRef.current?.focus();
        } else {
          setFailure(failed);
        }
        return;
      }
      try {
        await useUserStore.getState().signIn(undefined, address, password);
      } catch {
        setFailure({ kind: 'signInFailed' });
        return;
      }
      setLeaving(true);
      const handled = await runAfterSignUp({ next, intent, navigate });
      if (!handled) navigate(routes.home, { replace: true });
    });
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    attempt();
  };

  const filled = guestCard?.filledBoxes ?? [];
  const hasCard = guestCard !== null && guestCard.name.trim() !== '';

  let notice: React.ReactNode = null;
  if (failure?.kind === 'signInFailed') {
    notice = (
      <Notice tone="red" icon="info" role="alert" focus>
        {t('auth.signUp.signInFailed')}{' '}
        <RouterLink className="au-lk vh-hit" to={routes.signIn}>{t('auth.signUp.signIn')}</RouterLink>
      </Notice>
    );
  } else if (failure) {
    notice = (
      <ErrorNotice error={failure} onRetry={attempt}
        own={{
          emailUsed: (
            <>
              <b>{t('auth.signUp.emailUsedTitle')}</b>{' '}
              <Trans t={t as never} i18nKey="auth.signUp.emailUsedText"
                components={{
                  signIn: <RouterLink className="au-lk vh-hit" to={wayInLink(routes.signIn, next, intent)} />,
                  reset: <RouterLink className="au-lk vh-hit" to={routes.forgotPassword} />,
                }} />
            </>
          ),
        }} />
    );
  }

  return (
    <div className="au-f">
      <h1>{t('auth.signUp.title')}</h1>
      {filled.length > 0 && (
        <Notice tone="green" icon="saved">
          <b>{t('auth.signUp.cardTitle')}</b> {t('auth.signUp.filled', { count: filled.length, list: filled.join(', ') })}
        </Notice>
      )}
      {hasCard && filled.length === 0 && (
        <Notice tone="green" icon="saved" className="au-notice--phone">
          <b>{t('auth.brand.saved', { name: guestCard.name })}</b> {t('auth.brand.savedMore', { possessive: pronounsFor(guestCard.gender).possessive })}
        </Notice>
      )}
      {notice}
      <form onSubmit={submit} noValidate aria-label={t('auth.signUp.title')}>
        <Field label={t('auth.common.email')} error={errors.email}>
          {({ id, describedBy, invalid }) => (
            <input id={id} ref={emailRef} className={invalid ? 'au-input au-input--err' : 'au-input'} type="email" name="email" autoComplete="username"
              inputMode="email" placeholder={t('auth.common.emailPlaceholder')} value={email} onChange={(e) => setEmail(e.target.value)}
              aria-invalid={invalid || undefined} aria-describedby={describedBy} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          )}
        </Field>
        <Field label={t('auth.common.password')} error={errors.password} extraDescribedBy={rulesId}>
          {({ id, describedBy, invalid }) => (
            <>
              <PasswordInput id={id} inputRef={passwordRef} name="new-password" value={password} onChange={setPassword} describedBy={describedBy}
                invalid={invalid} autoComplete="new-password" />
              <PasswordChecklist value={password} id={rulesId} />
            </>
          )}
        </Field>
        <ConsentCheck id={consentId} checked={agreed} onChange={setAgreed} error={errors.consent} />
        <Button type="submit" variant="contained" color="primary" className="au-btn" disabled={pending} aria-busy={pending}>
          {pending ? (<><AuthIcon name="hourglass" />{t('auth.signUp.pending')}</>) : t('auth.signUp.submit')}
        </Button>
      </form>
      <ProviderButtons onProvider={(name) => signInWithProvider(name, next, intent)} disabled={pending} />
      <p className="au-alt">
        {t('auth.signUp.haveAccount')}
        <RouterLink className="au-lk vh-hit" to={wayInLink(routes.signIn, next, intent)}>{t('auth.signUp.signIn')}</RouterLink>
      </p>
    </div>
  );
}

/** A path kept for a provider sign-in that was never finished must not catch a later sign-up. */
function useReturnToCleared() {
  React.useEffect(() => clearReturnTo(), []);
}
