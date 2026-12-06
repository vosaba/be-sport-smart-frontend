import { type ReactNode, type RefObject, useId } from 'react';
import { Controller, type FieldError, type UseFormReturn } from 'react-hook-form';
import { Trans } from 'react-i18next';

import { LetterPatch, SegmentedControl, Tag, VhIcon } from '../../../components/vh';
import { ageOn } from '../../../domain/age';
import type { Gender } from '../../../domain/athlete';
import { isoDate, shortDateYear } from '../../../domain/dates';
import type { SportCatalogue } from '../../../domain/sports/catalogue';
import type { SportNames } from '../../../hooks/useSportName';
import { routes } from '../../../routes';
import type { Translate } from '../../scorecard/translate';

import { type AthleteFormMode, type AthleteFormValues, birthYears, NAME_MAX, type TakenColours } from './athleteFormSchema';
import { ColourSwatches } from './ColourSwatches';
import { PlaysField } from './PlaysField';

export interface AthleteFormProps {
  form: UseFormReturn<AthleteFormValues>;
  mode: AthleteFormMode;
  taken: TakenColours;
  catalogue: SportCatalogue | null;
  names: Pick<SportNames, 'sportName' | 'positionName'>;
  /** The catalogue length ("re-ranks all {total} sports"); null while it loads. */
  total: number | null;
  today: Date;
  t: Translate;
  /** The month names for the select ("January"…), from the page's language. */
  monthNames: string[];
  /** Edit: when consent was given (ISO date-time). */
  consentGivenAt?: string | null;
  /** The name hint under Name: shown on the phone and the first-athlete page; the desktop dialog hides it (design B). */
  nameHint?: boolean;
  /** Design B's desktop columns: the plays hint without "They are marked in the standings." (the phone keeps it). */
  shortPlaysHint?: boolean;
  /** Add: the form note at the end ("Saving fills Event S…"). C4 replaces it with the preview note. */
  formNote?: boolean;
  /**
   * Edit: the birth hint's "Changing the birth date or gender re-ranks all {total} sports." (C3). Design B moves that
   * sentence into the preview note, so the dialog with the preview passes false and the hint reads as on add.
   */
  rerankHint?: boolean;
  /** Fields to leave out (C4's steps and preview place some elsewhere, e.g. the colour under the card). */
  hide?: Partial<Record<'who' | 'plays' | 'colour' | 'consent', boolean>>;
  /** Drawn after the fields (edit: the delete section). */
  children?: ReactNode;
}

const shown = (error: FieldError | undefined, touched: boolean | undefined, submitted: boolean) =>
  error?.message && (touched || submitted) ? error.message : undefined;

/**
 * The athlete form (design option A's one column; G4-C3): Name, Birth month and year, Gender, Plays, Colour, Consent
 * (add) or "Consent given on …" (edit), and on add the form note. The fields are separate blocks so C4's phone steps,
 * preview column and first-athlete page can place them differently (`hide`).
 */
export function AthleteForm({
  form, mode, taken, catalogue, names, total, today, t, monthNames, consentGivenAt, nameHint = true, formNote = true, rerankHint = true, shortPlaysHint = false, hide = {}, children,
}: AthleteFormProps) {
  const id = useId();
  const { control, register, watch, formState } = form;
  const { errors, touchedFields, isSubmitted } = formState;
  const k = (key: string, options?: Record<string, unknown>) => t(`family.athletes.${key}`, options);
  const err = (key: string | undefined) => (key ? k(`errors.${key}`, { max: NAME_MAX }) : undefined);

  const [name, birthMonth, birthYear] = watch(['name', 'birthMonth', 'birthYear']);
  const birthSet = birthMonth !== '' && birthYear !== '';
  const age = birthSet ? ageOn(Number(birthYear), Number(birthMonth), today) : null;
  const birthError = errors.birthMonth?.message === 'birthInFuture' ? 'birthInFuture'
    : shown(errors.birthMonth, touchedFields.birthMonth, isSubmitted) ?? shown(errors.birthYear, touchedFields.birthYear, isSubmitted);

  let birthHint: string;
  if (age === null || birthError) birthHint = k('birth.hint');
  else if (mode === 'add' || !rerankHint) birthHint = k('birth.ageAdd', { age });
  else birthHint = total ? k('birth.ageEdit', { age, total }) : k('birth.ageEditNoTotal', { age });

  const nameError = shown(errors.name, touchedFields.name, isSubmitted);
  const rowErrors: Record<number, string | undefined> = {};
  const playsErrors = errors.plays as unknown as (Record<string, FieldError> & FieldError)[] | FieldError | undefined;
  if (Array.isArray(playsErrors)) {
    playsErrors.forEach((e, index) => {
      const message = e?.message ?? e?.position?.message;
      if (message) rowErrors[index] = err(message);
    });
  }
  const playsListError = !Array.isArray(playsErrors) ? (playsErrors as FieldError | undefined)?.message : undefined;

  const ids = {
    name: `${id}-name`, nameHint: `${id}-name-hint`, nameErr: `${id}-name-err`,
    birth: `${id}-birth`, birthHint: `${id}-birth-hint`, gender: `${id}-gender`, genderHint: `${id}-gender-hint`,
    plays: `${id}-plays`, playsHint: `${id}-plays-hint`,
  };
  const describe = (...list: (string | false | undefined)[]) => list.filter(Boolean).join(' ') || undefined;

  return (
    <div className="af-form">
      {!hide.who && (
        <>
          <div className="af-field">
            <label className="af-label" htmlFor={ids.name}>{k('name.label')}</label>
            <input id={ids.name} className={nameError ? 'af-input af-input--err' : 'af-input'} type="text" autoComplete="off"
              maxLength={NAME_MAX} placeholder={k('name.placeholder')} aria-invalid={!!nameError}
              aria-describedby={describe(nameError && ids.nameErr, nameHint && ids.nameHint)} {...register('name')} />
            {nameError && <span id={ids.nameErr} className="af-err">{err(nameError)}</span>}
            {nameHint && <span id={ids.nameHint} className="af-hint">{k('name.hint')}</span>}
          </div>

          <div className="af-2">
            <div className="af-field" role="group" aria-labelledby={ids.birth} aria-describedby={ids.birthHint}>
              <span className="af-label" id={ids.birth}>{k('birth.label')}</span>
              <div className="af-2 af-2--tight">
                <select className={birthMonth === '' ? 'af-select af-select--ph' : 'af-select'} aria-label={k('birth.monthLabel')}
                  aria-invalid={!!birthError} {...register('birthMonth', { setValueAs: (v) => (v === '' ? '' : Number(v)) })}>
                  <option value="">{k('birth.month')}</option>
                  {monthNames.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
                <select className={birthYear === '' ? 'af-select af-select--ph' : 'af-select'} aria-label={k('birth.yearLabel')}
                  aria-invalid={!!birthError} {...register('birthYear', { setValueAs: (v) => (v === '' ? '' : Number(v)) })}>
                  <option value="">{k('birth.year')}</option>
                  {birthYears(today).map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
              {birthError && <span className="af-err" role="alert">{err(birthError)}</span>}
              <span id={ids.birthHint} className="af-hint">{birthHint}</span>
            </div>

            <div className="af-field">
              <span className="af-label" id={ids.gender}>{k('gender.label')}</span>
              <Controller control={control} name="gender" render={({ field }) => (
                <SegmentedControl<Gender> label={k('gender.label')} value={field.value === '' ? null : field.value}
                  onChange={(v) => { field.onChange(v); field.onBlur(); }}
                  options={[{ value: 'Female', label: k('gender.girl') }, { value: 'Male', label: k('gender.boy') }]} />
              )} />
              <span id={ids.genderHint} className="af-hint">{k('gender.hint')}</span>
            </div>
          </div>
        </>
      )}

      {!hide.plays && (
        <div className="af-field">
          <span className="af-label" id={ids.plays}>{k('plays.label')}<span className="af-opt">{k('plays.optional')}</span></span>
          <Controller control={control} name="plays" render={({ field }) => (
            <PlaysField value={field.value} onChange={(v) => { field.onChange(v); field.onBlur(); }} catalogue={catalogue} names={names}
              rowErrors={rowErrors} t={t} labelledBy={ids.plays} describedBy={ids.playsHint} />
          )} />
          {playsListError && <span className="af-err" role="alert">{err(playsListError)}</span>}
          <span id={ids.playsHint} className="af-hint">{k(shortPlaysHint ? 'plays.hintShort' : 'plays.hint')}</span>
        </div>
      )}

      {!hide.colour && <ColourField form={form} taken={taken} t={t} />}

      {!hide.consent && mode === 'add' && (
        <div className="af-consent">
          <label className="af-check">
            <input type="checkbox" className="af-cbx" {...register('consent')} />
            <span>
              <Trans t={t as never} i18nKey="family.athletes.consent.linePLACEHOLDER" components={{
                terms: <a href={routes.terms} target="_blank" rel="noopener noreferrer" />,
                privacy: <a href={routes.privacy} target="_blank" rel="noopener noreferrer" />,
              }} />
            </span>
          </label>
          <Tag>{k('consent.tag')}</Tag>
        </div>
      )}
      {!hide.consent && mode === 'edit' && consentGivenAt && (
        <p className="af-fine">{k('consent.given', { date: shortDateYear(isoDate(new Date(consentGivenAt))) })}</p>
      )}

      {children}

      {formNote && mode === 'add' && <FormNote name={name} t={t} />}
    </div>
  );
}

/**
 * "Colour": the six swatches and their hint. In the form (option A, the phone) or under the preview card (option B,
 * hint "Picked on the card it marks.").
 */
export function ColourField({ form, taken, t, hint }: { form: UseFormReturn<AthleteFormValues>; taken: TakenColours; t: Translate; hint?: string }) {
  const id = useId();
  return (
    <div className="af-field">
      <span className="af-label" id={`${id}-colour`}>{t('family.athletes.colour.label')}</span>
      <Controller control={form.control} name="colour" render={({ field }) => (
        <ColourSwatches value={field.value} onChange={field.onChange} taken={taken} labelledBy={`${id}-colour`} t={t} />
      )} />
      <span className="af-hint">{hint ?? t('family.athletes.colour.hint')}</span>
    </div>
  );
}

/** "Saving fills Event S (age and gender) and earns Noah the S patch." (design A; C4 replaces it with the preview note). */
export function FormNote({ name, t, className }: { name: string; t: Translate; className?: string }) {
  const trimmed = name.trim();
  return (
    <p className={className ? `af-note ${className}` : 'af-note'}>
      <LetterPatch letter="S" state="earned" size="sm" />
      <span>
        <Trans t={t as never} i18nKey={trimmed ? 'family.athletes.note.named' : 'family.athletes.note.unnamed'}
          values={{ name: trimmed }} components={{ b: <b /> }} />
      </span>
    </p>
  );
}

/** A refused save: the server's message at the top of the form (focused, so it is read out). */
export function ServerAlert({ message, alertRef }: { message: string | null; alertRef: RefObject<HTMLDivElement> }) {
  if (!message) return null;
  return (
    <div className="af-alert" role="alert" tabIndex={-1} ref={alertRef}>
      <VhIcon name="info" /><span>{message}</span>
    </div>
  );
}
