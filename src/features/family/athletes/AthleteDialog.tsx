import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import { useId, useState } from 'react';

import { VhIcon } from '../../../components/vh';
import type { Athlete } from '../../../domain/athlete';
import { useAthleteStore } from '../../../stores/AthleteStore';
import { VhThemeProvider } from '../../../theme/vh/VhThemeProvider';

import { AddAthleteSteps } from './AddAthleteSteps';
import { AthleteCardPreview } from './AthleteCardPreview';
import { AthleteForm, ServerAlert } from './AthleteForm';
import type { AthleteInitialValues } from './athleteFormSchema';
import { DeleteAthleteSection } from './DeleteAthleteSection';
import { useEditorInputs, useSaveAthlete } from './useAthleteEditor';
import { useAthleteForm } from './useAthleteForm';

import './athletes.css';

export type AthleteDialogProps =
  | { mode: 'add'; initialValues?: AthleteInitialValues; athlete?: undefined; onCancel: () => void; onSaved: (athlete: Athlete) => void; onDeleted?: undefined }
  | { mode: 'edit'; athlete: Athlete; initialValues?: undefined; onCancel: () => void; onSaved: (athlete: Athlete) => void; onDeleted: (athlete: Athlete) => void };

/**
 * Add athlete / Edit {Name}. Desktop (G4-C4, design option B): a wide dialog over the dimmed page with a top line in
 * the colour being picked (edit: the athlete's), ✕, two columns (the form · the live card with its colour under it),
 * and "Cancel" + "Save athlete" / "Save changes" at the foot. Phone: add is three steps (AddAthleteSteps); edit stays
 * C3's full-screen sheet with "Cancel" at the top and Save pinned at the foot. Escape and ✕ cancel; focus returns to
 * what opened it (MUI). Save stays off until the form is valid; a refused save shows its message at the top.
 */
export function AthleteDialog(props: AthleteDialogProps) {
  const { mode, athlete, onCancel, onSaved } = props;
  const { t, phone, catalogue, total, names, today, monthNames, taken, profile } = useEditorInputs(athlete?.id);
  const k = (key: string, options?: Record<string, unknown>) => t(`family.athletes.${key}`, options);
  const form = useAthleteForm({ mode, athlete, initialValues: props.initialValues, taken, catalogue, today });
  const { save, saving, serverError, bodyRef, alertRef } = useSaveAthlete({ mode, athlete, t, names, onSaved });
  const [deleting, setDeleting] = useState(false);
  const titleId = useId();

  const colour = form.watch('colour');
  const lineColour = mode === 'edit' && athlete ? athlete.colour : colour;
  const title = mode === 'add' ? k('addTitle') : k('editTitle', { name: athlete?.name ?? '' });
  const busy = saving || deleting;
  const steps = phone && mode === 'add';

  const cancel = () => {
    if (!busy) onCancel();
  };

  const saveButton = (
    <Button type="submit" variant="contained" color="primary" startIcon={<VhIcon name="check" />}
      disabled={!form.formState.isValid || busy} className="af-save">
      {saving ? k('saving') : mode === 'add' ? k('saveAdd') : k('saveEdit')}
    </Button>
  );

  const phoneTop = (
    <header className="af-top">
      <Button variant="text" onClick={cancel} className="af-top-cancel">{k('cancel')}</Button>
      <h2 id={titleId}>{title}</h2>
      <span aria-hidden="true" />
    </header>
  );

  const deleteSection = mode === 'edit' && athlete && props.onDeleted && (
    <DeleteAthleteSection athlete={athlete} t={t} onBusyChange={setDeleting}
      onDelete={(cancelOpenCombineDay) => useAthleteStore.getState().deleteAthlete(athlete.id, { cancelOpenCombineDay })}
      onDeleted={() => props.onDeleted(athlete)} />
  );

  // Desktop: the colour moves under the card (B); the name hint and the edit's re-rank sentence go (the ticks and the
  // preview note say them). Phone edit keeps C3's single column.
  const fields = (
    <AthleteForm form={form} mode={mode} taken={taken} catalogue={catalogue} names={names} total={total} today={today} t={t}
      monthNames={monthNames} consentGivenAt={athlete?.consentGivenAt} formNote={false} nameHint={phone}
      rerankHint={phone} shortPlaysHint={!phone} hide={phone ? undefined : { colour: true }}>
      {deleteSection}
    </AthleteForm>
  );

  let content;
  if (steps) {
    content = (
      <AddAthleteSteps form={form} taken={taken} catalogue={catalogue} names={names} total={total} today={today} t={t} monthNames={monthNames}
        profile={profile} saving={saving} alert={<ServerAlert message={serverError} alertRef={alertRef} />} bodyRef={bodyRef}
        onSave={(values) => void save(values)} top={phoneTop} variant="sheet" />
    );
  } else {
    content = (
      <form className="af-dlg-in" onSubmit={form.handleSubmit(save)} noValidate data-mode={mode}>
        {phone ? phoneTop : (
          <header className="af-head">
            <span className="af-kline" aria-hidden="true" />
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="af-iconbtn af-close" aria-label={k('close')} onClick={cancel}><VhIcon name="close" /></button>
          </header>
        )}
        <div className="af-body" ref={bodyRef}>
          <ServerAlert message={serverError} alertRef={alertRef} />
          {phone ? fields : (
            <div className="af-ab2">
              {fields}
              <AthleteCardPreview form={form} mode={mode} athlete={athlete} taken={taken} today={today} profile={profile} total={total} t={t} />
            </div>
          )}
        </div>
        {phone ? (
          <footer className="af-foot af-foot--phone">{saveButton}</footer>
        ) : (
          <footer className="af-foot">
            <span className="af-sp" />
            <Button variant="text" onClick={cancel} disabled={busy}>{k('cancel')}</Button>
            {saveButton}
          </footer>
        )}
      </form>
    );
  }

  return (
    <Dialog open fullScreen={phone} scroll="paper" aria-labelledby={titleId}
      onClose={(_e, reason) => { if (reason !== 'backdropClick') cancel(); }}
      PaperProps={{ className: phone ? 'af-dlg af-dlg--phone' : 'af-dlg af-dlg--wide', style: { ['--kc' as string]: `var(--athlete-${lineColour})` } }}>
      <VhThemeProvider className="af-scope">{content}</VhThemeProvider>
    </Dialog>
  );
}
