// Set a new password from the emailed link (G6-C2; design p13 A "New password", "Link expired", "Done"). The link's
// uid and token were taken out of the address by the page and are only held in memory.
import Button from '@mui/material/Button';
import * as React from 'react';
import { useId, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';

import { VhIcon } from '../../components/vh';
import { type AuthError, toAuthError } from '../../features/auth/authErrors';
import { AuthIcon } from '../../features/auth/authIcons';
import { Field, PasswordChecklist, PasswordInput } from '../../features/auth/AuthParts';
import { ErrorNotice } from '../../features/auth/ErrorNotice';
import { passwordMeetsRules } from '../../features/auth/passwordRules';
import { forgetResetLink, type ResetLink } from '../../features/auth/resetLink';
import { usePending } from '../../features/auth/useAuthForm';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';
import { IdentityService } from '../../services/identity-service/IdentityService';

const identityService = new IdentityService();

export interface ResetPasswordFormProps {
  link: ResetLink;
  /** "Send a new link": the page goes back to the request. */
  onNeedNewLink: () => void;
}

type Stage = 'form' | 'expired' | 'done';

export function ResetPasswordForm({ link, onNeedNewLink }: ResetPasswordFormProps): React.JSX.Element {
  const { t } = useStaticTranslation();
  const { pending, run } = usePending();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [failure, setFailure] = useState<AuthError | null>(null);
  const [stage, setStage] = useState<Stage>('form');
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const rulesId = useId();

  const attempt = () => {
    const found: { password?: string; confirm?: string } = {};
    if (!password) found.password = t('auth.common.errors.passwordRequired');
    else if (!passwordMeetsRules(password)) found.password = t('auth.signUp.passwordRules');
    if (!found.password) {
      if (!confirm) found.confirm = t('auth.reset.confirmRequired');
      else if (confirm !== password) found.confirm = t('auth.reset.mismatch');
    }
    setErrors(found);
    setFailure(null);
    if (found.password) return void passwordRef.current?.focus();
    if (found.confirm) return void confirmRef.current?.focus();
    void run(async () => {
      try {
        await identityService.resetPassword(link.userId, link.token, password);
        forgetResetLink();
        setStage('done');
      } catch (error) {
        const failed = toAuthError(error);
        if (failed.kind === 'linkInvalid') {
          forgetResetLink();
          setStage('expired');
        } else if (failed.kind === 'invalid') {
          setErrors({ password: t('auth.signUp.passwordRules') });
          passwordRef.current?.focus();
        } else {
          setFailure(failed);
        }
      }
    });
  };

  if (stage === 'expired') {
    return (
      <div className="au-f">
        <h1>{t('auth.forgot.expiredTitle')}</h1>
        <p className="au-p">{t('auth.forgot.expiredText')}</p>
        <Button type="button" variant="contained" color="primary" className="au-btn" onClick={onNeedNewLink}>
          <AuthIcon name="send" />{t('auth.forgot.newLink')}
        </Button>
        <p className="au-alt"><RouterLink className="au-lk vh-hit" to={routes.signIn}>{t('auth.common.backToSignIn')}</RouterLink></p>
      </div>
    );
  }

  if (stage === 'done') {
    return (
      <div className="au-f">
        <span className="au-okring" aria-hidden="true"><VhIcon name="check" /></span>
        <h1 tabIndex={-1} ref={(el) => el?.focus()}>{t('auth.reset.doneTitle')}</h1>
        <p className="au-p">{t('auth.reset.doneText')}</p>
        <Button component={RouterLink} to={routes.signIn} variant="contained" color="primary" className="au-btn">{t('auth.reset.doneAction')}</Button>
      </div>
    );
  }

  return (
    <div className="au-f">
      <h1>{t('auth.reset.title')}</h1>
      {failure && <ErrorNotice error={failure} onRetry={attempt} />}
      <form onSubmit={(e) => { e.preventDefault(); attempt(); }} noValidate aria-label={t('auth.reset.title')}>
        <Field label={t('auth.reset.newPassword')} error={errors.password} extraDescribedBy={rulesId}>
          {({ id, describedBy, invalid }) => (
            <>
              <PasswordInput id={id} inputRef={passwordRef} name="new-password" value={password} onChange={setPassword} describedBy={describedBy}
                invalid={invalid} autoComplete="new-password" />
              <PasswordChecklist value={password} id={rulesId} />
            </>
          )}
        </Field>
        <Field label={t('auth.reset.confirm')} error={errors.confirm}>
          {({ id, describedBy, invalid }) => (
            <PasswordInput id={id} inputRef={confirmRef} name="confirm-password" value={confirm} onChange={setConfirm} describedBy={describedBy}
              invalid={invalid} autoComplete="new-password" />
          )}
        </Field>
        <Button type="submit" variant="contained" color="primary" className="au-btn" disabled={pending} aria-busy={pending}>
          {pending ? (<><AuthIcon name="hourglass" />{t('auth.reset.saving')}</>) : t('auth.reset.save')}
        </Button>
      </form>
      <p className="au-alt"><RouterLink className="au-lk vh-hit" to={routes.signIn}>{t('auth.common.backToSignIn')}</RouterLink></p>
    </div>
  );
}
