// The small parts every way-in page is made of (G6-C2): the design's .xn notice, .field, .pwrow, .plist, .provs,
// .consent and .tag, drawn with the Varsity Heritage tokens. Class names carry the design's au- prefix (auth.css).
import { type ReactNode, useId, useState } from 'react';
import { Trans } from 'react-i18next';
import { Link as RouterLink } from 'react-router-dom';

import { VhIcon, type VhIconName } from '../../components/vh';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';

import { AuthIcon } from './authIcons';
import { passwordChecks } from './passwordRules';
import { useFocusOnAppear } from './useAuthForm';

import './auth.css';

/** The "placeholder text" marker the design draws beside the Terms and Privacy links and on the legal pages. */
export function PlaceholderTag() {
  const { t } = useStaticTranslation();
  return <span className="au-tag">{t('auth.common.placeholderTag')}</span>;
}

export type NoticeTone = 'red' | 'gold' | 'green';

export interface NoticeProps {
  tone: NoticeTone;
  icon: Extract<VhIconName, 'info' | 'clock' | 'check' | 'offline' | 'saved'>;
  /** alert: a failure that just happened (announced at once). status: a note that was there when the page opened. */
  role?: 'alert' | 'status';
  /** Move focus here when it appears (a failed call). */
  focus?: boolean;
  className?: string;
  children: ReactNode;
}

/** The design's .xn: an icon and a short bold sentence, then what to do. Never the server's own words. */
export function Notice({ tone, icon, role = 'status', focus = false, className, children }: NoticeProps) {
  const ref = useFocusOnAppear<HTMLDivElement>(focus);
  return (
    <div className={`au-notice au-notice--${tone}${className ? ` ${className}` : ''}`} role={role} tabIndex={focus ? -1 : undefined} ref={ref}>
      <VhIcon name={icon} size={18} />
      <span>{children}</span>
    </div>
  );
}

export interface FieldProps {
  label: string;
  error?: string | null;
  /** The input, given the ids it needs. */
  children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode;
  extraDescribedBy?: string;
}

/** A labelled field with its error under it (the design's .field and .err). */
export function Field({ label, error, children, extraDescribedBy }: FieldProps) {
  const id = useId();
  const errorId = `${id}-err`;
  const describedBy = [extraDescribedBy, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className="au-field">
      <label htmlFor={id}>{label}</label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {error && (
        <span className="au-err" id={errorId}>
          <VhIcon name="info" size={18} />
          {error}
        </span>
      )}
    </div>
  );
}

export interface PasswordInputProps {
  value: string;
  onChange: (value: string) => void;
  id: string;
  describedBy?: string;
  invalid?: boolean;
  autoComplete: 'current-password' | 'new-password';
  disabled?: boolean;
  name?: string;
  /** The ref of the input, so a form can focus it. */
  inputRef?: React.Ref<HTMLInputElement>;
}

/** The password input with its show/hide button (44 px hit area; the design draws 40). */
export function PasswordInput({ value, onChange, id, describedBy, invalid, autoComplete, disabled, name, inputRef }: PasswordInputProps) {
  const { t } = useStaticTranslation();
  const [shown, setShown] = useState(false);
  return (
    <div className="au-pwrow">
      <input id={id} ref={inputRef} className={invalid ? 'au-input au-input--err' : 'au-input'} type={shown ? 'text' : 'password'} name={name}
        value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} aria-invalid={invalid || undefined}
        aria-describedby={describedBy} disabled={disabled} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button type="button" className="au-iconbtn vh-hit" onClick={() => setShown((s) => !s)}
        aria-label={shown ? t('auth.common.hidePassword') : t('auth.common.showPassword')}>
        {shown ? <AuthIcon name="eye-off" size={20} /> : <VhIcon name="eye" size={20} />}
      </button>
    </div>
  );
}

/** The live checklist of Identity's password rules. A rule that holds is ticked; the others show a dash. */
export function PasswordChecklist({ value, id }: { value: string; id: string }) {
  const { t } = useStaticTranslation();
  return (
    <ul className="au-plist" id={id} aria-label={t('auth.common.passwordRulesLabel')}>
      {passwordChecks(value).map(({ rule, ok }) => (
        <li key={rule} className={ok ? 'au-plist__ok' : undefined} data-rule={rule} data-ok={ok}>
          <VhIcon name={ok ? 'check' : 'minus'} size={15} />
          {t(`auth.signUp.rules.${rule}`)}
          {ok && <span className="au-sr"> {t('auth.signUp.ruleDone')}</span>}
        </li>
      ))}
    </ul>
  );
}

/** "or", then Continue with Google and GitHub. */
export function ProviderButtons({ onProvider, disabled }: { onProvider: (provider: 'google' | 'github') => void; disabled?: boolean }) {
  const { t } = useStaticTranslation();
  return (
    <>
      <div className="au-or" aria-hidden="true"><span>{t('auth.common.or')}</span></div>
      <div className="au-provs">
        <button type="button" className="au-prov" disabled={disabled} onClick={() => onProvider('google')}>
          <i className="au-pm" aria-hidden="true">G</i>{t('auth.common.google')}
        </button>
        <button type="button" className="au-prov" disabled={disabled} onClick={() => onProvider('github')}>
          <i className="au-pm au-pm--dk" aria-hidden="true">GH</i>{t('auth.common.github')}
        </button>
      </div>
    </>
  );
}

/** "Terms · Privacy" with the placeholder marker (the design's .au-legal). */
export function LegalLinks() {
  const { t } = useStaticTranslation();
  return (
    <p className="au-legal">
      <RouterLink to={routes.terms} className="au-lk vh-hit">{t('auth.common.terms')}</RouterLink>
      <span aria-hidden="true">·</span>
      <RouterLink to={routes.privacy} className="au-lk vh-hit">{t('auth.common.privacy')}</RouterLink>
      <PlaceholderTag />
    </p>
  );
}

/** The consent line with its two links; a checkbox the size of a thumb. */
export function ConsentCheck({ checked, onChange, error, id, disabled }: {
  checked: boolean; onChange: (checked: boolean) => void; error?: string | null; id: string; disabled?: boolean;
}) {
  const { t } = useStaticTranslation();
  const errorId = `${id}-err`;
  return (
    <div className={error ? 'au-consent au-consent--err' : 'au-consent'}>
      <label className="au-check" htmlFor={id}>
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled}
          aria-invalid={Boolean(error) || undefined} aria-describedby={error ? errorId : undefined} />
        <span className="au-cbx" aria-hidden="true" />
        <span>
          <Trans t={t as never} i18nKey="auth.signUp.consent"
            components={{
              terms: <RouterLink to={routes.terms} className="au-lk" target="_blank" rel="noopener" />,
              privacy: <RouterLink to={routes.privacy} className="au-lk" target="_blank" rel="noopener" />,
            }} />
        </span>
      </label>
      <PlaceholderTag />
      {error && (
        <span className="au-err" id={errorId}>
          <VhIcon name="info" size={18} />
          {error}
        </span>
      )}
    </div>
  );
}
