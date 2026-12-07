// Forgot password (G6-C2; design p13 A): the request, and "Check your email". The answer is the same whether or not
// the address has an account, and the page never says which; the address is shown with its local part masked.
import Button from '@mui/material/Button';
import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import { Trans } from 'react-i18next';
import { Link as RouterLink } from 'react-router-dom';

import { VhIcon } from '../../components/vh';
import { type AuthError, toAuthError } from '../../features/auth/authErrors';
import { AuthIcon } from '../../features/auth/authIcons';
import { Field } from '../../features/auth/AuthParts';
import { ErrorNotice } from '../../features/auth/ErrorNotice';
import { looksLikeEmail, maskEmail } from '../../features/auth/maskEmail';
import { usePending } from '../../features/auth/useAuthForm';
import { clock, useCountdown } from '../../features/auth/useCountdown';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';
import { IdentityService } from '../../services/identity-service/IdentityService';

const identityService = new IdentityService();

/** "Send again" wakes after this long. */
export const SEND_AGAIN_AFTER_SECONDS = 60;

export function ForgotPasswordForm(): React.JSX.Element {
  const { t } = useStaticTranslation();
  const { pending, run } = usePending();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [failure, setFailure] = useState<AuthError | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const sentHeading = useRef<HTMLHeadingElement>(null);
  const remaining = useCountdown(sentAt, SEND_AGAIN_AFTER_SECONDS);

  useEffect(() => {
    if (sentTo) sentHeading.current?.focus();
  }, [sentTo]);

  const send = (address: string) => {
    setFailure(null);
    void run(async () => {
      try {
        await identityService.requestPasswordReset(address);
        setSentTo(address);
        setSentAt(Date.now());
      } catch (error) {
        setFailure(toAuthError(error));
      }
    });
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const address = email.trim();
    const error = !address ? t('auth.common.errors.emailRequired') : !looksLikeEmail(address) ? t('auth.common.errors.emailInvalid') : null;
    setEmailError(error);
    if (error) return void emailRef.current?.focus();
    send(address);
  };

  if (sentTo) {
    return (
      <div className="au-f">
        <span className="au-okring" aria-hidden="true"><VhIcon name="mail" /></span>
        <h1 tabIndex={-1} ref={sentHeading}>{t('auth.forgot.sentTitle')}</h1>
        <p className="au-p" data-testid="sent-text">
          <Trans t={t as never} i18nKey="auth.forgot.sentText" values={{ email: maskEmail(sentTo) }} components={{ email: <b /> }} />
        </p>
        {failure && <ErrorNotice error={failure} onRetry={() => send(sentTo)} />}
        <Button type="button" variant="outlined" className="au-btn" disabled={pending || remaining > 0} onClick={() => send(sentTo)}>
          {pending ? (<><AuthIcon name="hourglass" />{t('auth.forgot.sending')}</>) : t('auth.forgot.sendAgain')}
        </Button>
        {remaining > 0 && <p className="au-fine" aria-live="off">{t('auth.forgot.sendAgainIn', { time: clock(remaining) })}</p>}
        <p className="au-alt"><RouterLink className="au-lk vh-hit" to={routes.signIn}>{t('auth.common.backToSignIn')}</RouterLink></p>
      </div>
    );
  }

  return (
    <div className="au-f">
      <h1>{t('auth.forgot.title')}</h1>
      <p className="au-p">{t('auth.forgot.text')}</p>
      {failure && <ErrorNotice error={failure} onRetry={() => submit({ preventDefault: () => undefined } as React.FormEvent)} />}
      <form onSubmit={submit} noValidate aria-label={t('auth.forgot.title')}>
        <Field label={t('auth.common.email')} error={emailError}>
          {({ id, describedBy, invalid }) => (
            <input id={id} ref={emailRef} className={invalid ? 'au-input au-input--err' : 'au-input'} type="email" name="email" autoComplete="username"
              inputMode="email" placeholder={t('auth.common.emailPlaceholder')} value={email} onChange={(e) => setEmail(e.target.value)}
              aria-invalid={invalid || undefined} aria-describedby={describedBy} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          )}
        </Field>
        <Button type="submit" variant="contained" color="primary" className="au-btn" disabled={pending} aria-busy={pending}>
          {pending ? (<><AuthIcon name="hourglass" />{t('auth.forgot.sending')}</>) : (<><AuthIcon name="send" />{t('auth.forgot.send')}</>)}
        </Button>
      </form>
      <p className="au-alt"><RouterLink className="au-lk vh-hit" to={routes.signIn}>{t('auth.common.backToSignIn')}</RouterLink></p>
    </div>
  );
}
