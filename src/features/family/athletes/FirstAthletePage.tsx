import Button from '@mui/material/Button';
import { useEffect, useId, useRef } from 'react';
import { useNavigate } from 'react-router-dom';

import { CardComesNote } from '../../../components/guest/CardComesNote';
import { VhIcon } from '../../../components/vh';
import emptyScorecard from '../../../components/vh/assets/empty-scorecard.svg';
import type { Athlete } from '../../../domain/athlete';
import { routes } from '../../../routes';
import { useAthleteStore } from '../../../stores/AthleteStore';
import { FamilyAccountSlot } from '../familySlots';

import { AddAthleteSteps } from './AddAthleteSteps';
import { AthleteCardPreview } from './AthleteCardPreview';
import { finishAdd, registerInlineAdd, useAthleteEditorStore } from './athleteEditorStore';
import { AthleteForm, ServerAlert } from './AthleteForm';
import type { AthleteInitialValues } from './athleteFormSchema';
import { useEditorInputs, useSaveAthlete } from './useAthleteEditor';
import { useAthleteForm } from './useAthleteForm';

import './athletes.css';

/**
 * "Name your first athlete" (G4-C4, design option B desktop 2): `/family` for a parent with no athlete yet (FamilyPage
 * draws it; never when GetAthletes failed). The athlete form inline, not a dialog: the form and the empty card preview
 * side by side on desktop, the three steps on the phone; the account below (C7's slot), so a parent without an
 * athlete can still download data, delete the account and sign out.
 *
 * It serves `openAdd` while the parent has no athlete (athleteEditorStore: registerInlineAdd): it reads the pending
 * call's `initialValues` (G6 prefills them from the guest card) and its save resolves that call under the call's
 * `navigate` rule. Without a pending call a save behaves as `navigate: true`: the new athlete is selected and the
 * parent lands on its scorecard. Leaving the page unsaved resolves the pending call with null.
 */
export function FirstAthletePage() {
  const inputs = useEditorInputs();
  const { t, phone } = inputs;
  const k = (key: string) => t(`family.first.${key}`);
  const request = useAthleteEditorStore((s) => (s.request?.kind === 'add' && s.request.served === 'inline' ? s.request : null));
  const saving = useRef(false);
  const unregister = useRef<(() => void) | null>(null);
  const unmounted = useRef(false);

  // Serve openAdd while mounted. A save that is still finishing when the page goes (the new athlete makes /family the
  // Profile) unregisters after it has resolved the call, so the call gets the athlete, not null.
  useEffect(() => {
    unmounted.current = false;
    unregister.current = registerInlineAdd();
    return () => {
      unmounted.current = true;
      if (!saving.current) unregister.current?.();
    };
  }, []);

  const savingState = {
    begin: () => { saving.current = true; },
    end: () => {
      saving.current = false;
      if (unmounted.current) unregister.current?.();
    },
  };

  return (
    <div className={phone ? 'fa-page fa-page--phone' : 'fa-page'}>
      <div className="fa-intro">
        {!phone && <img className="fa-art" src={emptyScorecard} alt="" />}
        <h1>{k('title')}</h1>
        <p>{k('text')}</p>
        {!phone && (
          <ul>
            {(['tickProfile', 'tickLater', 'tickNickname'] as const).map((key) => (
              <li key={key}><VhIcon name="check" />{k(key)}</li>
            ))}
          </ul>
        )}
      </div>
      {/* G6-C4: while a guest card is being saved as this athlete, say which boxes come with it. */}
      {request && <CardComesNote />}
      {/* A newer openAdd (G6's prefilled values) starts the form again with its values. */}
      <FirstAthleteForm key={request?.id ?? 'page'} requestId={request?.id ?? null} initialValues={request?.initialValues} inputs={inputs} savingState={savingState} />
      <FamilyAccountSlot layout="none" />
    </div>
  );
}

interface FirstAthleteFormProps {
  requestId: number | null;
  initialValues?: AthleteInitialValues;
  inputs: ReturnType<typeof useEditorInputs>;
  savingState: { begin: () => void; end: () => void };
}

function FirstAthleteForm({ requestId, initialValues, inputs, savingState }: FirstAthleteFormProps) {
  const { t, phone, catalogue, total, names, today, monthNames, taken, profile } = inputs;
  const navigate = useNavigate();
  const formLabelId = useId();
  const form = useAthleteForm({ mode: 'add', initialValues, taken, catalogue, today });

  const onSaved = (athlete: Athlete) => {
    if (requestId !== null && useAthleteEditorStore.getState().request?.id === requestId) {
      finishAdd(requestId, athlete, navigate, routes.scorecard);
    } else {
      useAthleteStore.getState().selectAthlete(athlete.id, 'link');
      navigate(routes.scorecard);
    }
  };
  const { save, saving, serverError, bodyRef, alertRef } = useSaveAthlete({ mode: 'add', t, names, onSaved });
  const run = async (values: Parameters<typeof save>[0]) => {
    savingState.begin();
    try {
      await save(values);
    } finally {
      savingState.end();
    }
  };
  const alert = <ServerAlert message={serverError} alertRef={alertRef} />;

  if (phone) {
    return (
      <AddAthleteSteps form={form} taken={taken} catalogue={catalogue} names={names} total={total} today={today} t={t} monthNames={monthNames}
        profile={profile} saving={saving} alert={alert} bodyRef={bodyRef} onSave={(values) => void run(values)} variant="page"
        label={t('family.first.form')} />
    );
  }

  return (
    <form className="fa-card" onSubmit={form.handleSubmit(run)} noValidate aria-labelledby={formLabelId} data-mode="add">
      <h2 className="af-sr" id={formLabelId}>{t('family.first.form')}</h2>
      <div className="fa-card__body" ref={bodyRef}>
        {alert}
        <div className="af-ab2">
          <AthleteForm form={form} mode="add" taken={taken} catalogue={catalogue} names={names} total={total} today={today} t={t}
            monthNames={monthNames} formNote={false} nameHint={false} shortPlaysHint hide={{ colour: true }} />
          <AthleteCardPreview form={form} mode="add" taken={taken} today={today} profile={profile} total={total} t={t} />
        </div>
      </div>
      <footer className="af-foot">
        <span className="af-sp" />
        <Button type="submit" variant="contained" color="primary" startIcon={<VhIcon name="check" />} disabled={!form.formState.isValid || saving} className="af-save">
          {saving ? t('family.athletes.saving') : t('family.athletes.saveAdd')}
        </Button>
      </footer>
    </form>
  );
}
