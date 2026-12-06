import Button from '@mui/material/Button';
import { type FormEvent, type ReactNode, type RefObject, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { Trans } from 'react-i18next';

import { LetterPatch, VhIcon } from '../../../components/vh';
import type { SportCatalogue } from '../../../domain/sports/catalogue';
import type { SportNames } from '../../../hooks/useSportName';
import type { Translate } from '../../scorecard/translate';

import { MiniCard } from './AthleteCardPreview';
import { AthleteForm } from './AthleteForm';
import { type AthleteFormValues, invalidFields, playsCatalogue, type TakenColours } from './athleteFormSchema';
import { previewFacts, type ProfilePoints } from './previewModel';

/** The three steps and the fields each one checks before "Next". */
const STEPS = [
  { key: 'who', fields: ['name', 'birthMonth', 'birthYear', 'gender'] },
  { key: 'playsColour', fields: ['plays', 'colour'] },
  { key: 'consent', fields: ['consent'] },
] as const satisfies readonly { key: string; fields: readonly (keyof AthleteFormValues)[] }[];

const HIDE = [
  { plays: true, colour: true, consent: true },
  { who: true, consent: true },
  { who: true, plays: true, colour: true },
] as const;

export interface AddAthleteStepsProps {
  form: UseFormReturn<AthleteFormValues>;
  taken: TakenColours;
  catalogue: SportCatalogue | null;
  names: Pick<SportNames, 'sportName' | 'positionName'>;
  total: number | null;
  today: Date;
  t: Translate;
  monthNames: string[];
  profile: ProfilePoints;
  saving: boolean;
  /** The server's message, drawn at the top of the step (C3's alert). */
  alert?: ReactNode;
  bodyRef?: RefObject<HTMLDivElement>;
  /** Step 3's "Save athlete" with valid values. */
  onSave: (values: AthleteFormValues) => void;
  /** The sheet's top bar ("Cancel" · "Add athlete"); the first-athlete page has none. */
  top?: ReactNode;
  /** sheet: inside the full-screen dialog, buttons pinned at the foot. page: the first-athlete page on the phone. */
  variant: 'sheet' | 'page';
  /** The accessible name of the form (the page's; the sheet is named by its dialog). */
  label?: string;
}

/**
 * Add athlete on the phone (G4-C4, design option B phone 1 to 3): three short steps under a mini card that fills in
 * and repaints as the parent types. 1 Who (name, birth, gender) → 2 Plays and colour → 3 Consent and Save. "Next" stays
 * off until the step is valid; "Back" keeps every value (one form underneath). Enter on a step goes to the next one.
 * Moving between steps puts focus on the step's (hidden) heading, so a screen reader hears "Step 2 of 3: …".
 */
export function AddAthleteSteps({
  form, taken, catalogue, names, total, today, t, monthNames, profile, saving, alert, bodyRef, onSave, top, variant, label,
}: AddAthleteStepsProps) {
  const [step, setStep] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const headingId = useId();
  const k = (key: string, options?: Record<string, unknown>) => t(`family.athletes.${key}`, options);

  const values = form.watch();
  const facts = previewFacts(values, today);
  const schemaOptions = useMemo(() => ({ mode: 'add' as const, today, catalogue: playsCatalogue(catalogue?.sports) }), [today, catalogue]);
  const invalid = invalidFields(values, schemaOptions);
  const stepValid = (n: number) => STEPS[n].fields.every((f) => !invalid.has(f));

  useEffect(() => {
    if (!moved.current) return;
    headingRef.current?.focus();
    bodyRef?.current?.scrollTo?.({ top: 0 });
  }, [step, bodyRef]);

  const go = (n: number) => {
    moved.current = true;
    setStep(n);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (step < STEPS.length - 1) {
      if (stepValid(step)) go(step + 1);
      else void form.trigger([...STEPS[step].fields]);
      return;
    }
    void form.handleSubmit(onSave)(event);
  };

  const stepName = (n: number) => k(`steps.${STEPS[n].key}`);
  const name = facts.name ?? k('steps.unnamed');
  const last = step === STEPS.length - 1;
  const nextLabel = step === 0 ? k('steps.nextPlays') : k('steps.nextConsent');

  return (
    <form className={`af-steps af-steps--${variant}`} onSubmit={submit} noValidate aria-label={label} data-step={step + 1}>
      {top}
      <div className={variant === 'sheet' ? 'af-body af-steps__body' : 'af-steps__body'} ref={bodyRef}>
        <ol className="af-stepper" aria-label={k('steps.label')}>
          {STEPS.map((s, i) => (
            <li key={s.key} className={i === step ? 'af-stepper__on' : i < step ? 'af-stepper__done' : undefined} aria-current={i === step ? 'step' : undefined}>
              <b aria-hidden="true">{i + 1}</b>
              <span>{stepName(i)}</span>
              {i < step && <span className="af-sr">, {k('steps.done')}</span>}
            </li>
          ))}
        </ol>
        <h3 className="af-sr" id={headingId} ref={headingRef} tabIndex={-1}>
          {k('steps.stepOf', { n: step + 1, count: STEPS.length, name: stepName(step) })}
        </h3>
        <MiniCard facts={facts} t={t} />
        {alert}
        <div role="group" aria-labelledby={headingId}>
          <AthleteForm form={form} mode="add" taken={taken} catalogue={catalogue} names={names} total={total} today={today} t={t}
            monthNames={monthNames} formNote={false} hide={HIDE[step]} />
        </div>
        {last && (
          <p className="ap-note">
            <LetterPatch letter="S" state="earned" size="sm" />
            <span>
              <Trans t={t as never} i18nKey={profile.points !== null ? 'family.athletes.steps.note' : 'family.athletes.steps.noteNoPoints'}
                values={{ points: profile.points, name }} components={{ b: <b /> }} />
            </span>
          </p>
        )}
      </div>
      <footer className={variant === 'sheet' ? 'af-foot af-steps__nav' : 'af-steps__nav af-steps__nav--page'}>
        {step > 0 && (
          <Button variant="outlined" color="primary" onClick={() => go(step - 1)} disabled={saving} className="af-steps__back">{k('steps.back')}</Button>
        )}
        {last ? (
          <Button type="submit" variant="contained" color="primary" disabled={!form.formState.isValid || saving} className="af-save">
            {saving ? k('saving') : k('saveAdd')}
          </Button>
        ) : (
          <Button type="submit" variant="contained" color="primary" disabled={!stepValid(step)} endIcon={<VhIcon name="arrow-right" />} className="af-steps__next">
            {nextLabel}
          </Button>
        )}
      </footer>
    </form>
  );
}
