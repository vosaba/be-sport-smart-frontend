import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useCallback, useId, useMemo, useRef, useState } from 'react';

import { isSaveError, toSaveError } from '../../../api/errors';
import { VhIcon } from '../../../components/vh';
import type { Athlete } from '../../../domain/athlete';
import { now } from '../../../domain/clock';
import { useSportName } from '../../../hooks/useSportName';
import { useStaticTranslation } from '../../../hooks/UseTranslation';
import { useAthleteStore } from '../../../stores/AthleteStore';
import { useSportCatalog } from '../../../stores/SportCatalogStore';
import { VhThemeProvider } from '../../../theme/vh/VhThemeProvider';
import type { Translate } from '../../scorecard/translate';
import { PHONE_QUERY } from '../../shell/useShell';

import { AthleteForm, FormNote } from './AthleteForm';
import { type AthleteFormValues, type AthleteInitialValues, takenColours, toAthleteInput } from './athleteFormSchema';
import { CONSENT_VERSION } from './consent';
import { DeleteAthleteSection } from './DeleteAthleteSection';
import { saveErrorMessage } from './serverErrors';
import { useAthleteForm, useMonthNames } from './useAthleteForm';

import './athletes.css';

export type AthleteDialogProps =
  | { mode: 'add'; initialValues?: AthleteInitialValues; athlete?: undefined; onCancel: () => void; onSaved: (athlete: Athlete) => void; onDeleted?: undefined }
  | { mode: 'edit'; athlete: Athlete; initialValues?: undefined; onCancel: () => void; onSaved: (athlete: Athlete) => void; onDeleted: (athlete: Athlete) => void };

/**
 * Add athlete / Edit {Name} (G4-C3, design option A's form). Desktop: a dialog over the dimmed page with a top line
 * in the colour being picked (edit: the athlete's), ✕, and "Cancel" + "Save athlete" / "Save changes" at the foot.
 * Phone: a full-screen sheet with "Cancel" at the top and Save pinned at the foot. Escape and ✕ cancel; focus returns
 * to what opened it (MUI). Save stays off until the form is valid; a refused save shows its message at the top.
 */
export function AthleteDialog(props: AthleteDialogProps) {
  const { mode, athlete, onCancel, onSaved } = props;
  const { t: ts, i18n } = useStaticTranslation();
  const t: Translate = useCallback((key, options) => ts(key, options ?? {}) as string, [ts]);
  const k = (key: string, options?: Record<string, unknown>) => t(`family.athletes.${key}`, options);
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const { catalogue, total } = useSportCatalog();
  const names = useSportName();
  const athletes = useAthleteStore((s) => s.athletes);
  const today = useMemo(() => now(), []);
  const monthNames = useMonthNames(i18n.resolvedLanguage);
  const taken = useMemo(() => takenColours(athletes, athlete?.id), [athletes, athlete?.id]);
  const form = useAthleteForm({ mode, athlete, initialValues: props.initialValues, taken, catalogue, today });
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const colour = form.watch('colour');
  const name = form.watch('name');
  const lineColour = mode === 'edit' && athlete ? athlete.colour : colour;
  const title = mode === 'add' ? k('addTitle') : k('editTitle', { name: athlete?.name ?? '' });
  const busy = saving || deleting;

  const save = form.handleSubmit(async (values: AthleteFormValues) => {
    setSaving(true);
    setServerError(null);
    try {
      const input = toAthleteInput(values);
      const store = useAthleteStore.getState();
      const saved = mode === 'add'
        ? await store.createAthlete(input, CONSENT_VERSION)
        : await store.updateAthlete((athlete as Athlete).id, input);
      onSaved(saved);
    } catch (e) {
      setSaving(false);
      setServerError(saveErrorMessage(isSaveError(e) ? e : toSaveError(e), t, names));
      setTimeout(() => {
        bodyRef.current?.scrollTo?.({ top: 0 });
        alertRef.current?.focus();
      }, 0);
    }
  });

  const cancel = () => {
    if (!busy) onCancel();
  };

  const saveButton = (
    <Button type="submit" variant="contained" color="primary" startIcon={<VhIcon name="check" />}
      disabled={!form.formState.isValid || busy} className="af-save">
      {saving ? k('saving') : mode === 'add' ? k('saveAdd') : k('saveEdit')}
    </Button>
  );

  return (
    <Dialog open fullScreen={phone} scroll="paper" aria-labelledby={titleId}
      onClose={(_e, reason) => { if (reason !== 'backdropClick') cancel(); }}
      PaperProps={{ className: phone ? 'af-dlg af-dlg--phone' : 'af-dlg', style: { ['--kc' as string]: `var(--athlete-${lineColour})` } }}>
      <VhThemeProvider className="af-scope">
        <form className="af-dlg-in" onSubmit={save} noValidate data-mode={mode}>
          {phone ? (
            <header className="af-top">
              <Button variant="text" onClick={cancel} className="af-top-cancel">{k('cancel')}</Button>
              <h2 id={titleId}>{title}</h2>
              <span aria-hidden="true" />
            </header>
          ) : (
            <header className="af-head">
              <span className="af-kline" aria-hidden="true" />
              <h2 id={titleId}>{title}</h2>
              <button type="button" className="af-iconbtn af-close" aria-label={k('close')} onClick={cancel}><VhIcon name="close" /></button>
            </header>
          )}
          <div className="af-body" ref={bodyRef}>
            {serverError && (
              <div className="af-alert" role="alert" tabIndex={-1} ref={alertRef}>
                <VhIcon name="info" /><span>{serverError}</span>
              </div>
            )}
            <AthleteForm form={form} mode={mode} taken={taken} catalogue={catalogue} names={names} total={total} today={today} t={t}
              monthNames={monthNames} consentGivenAt={athlete?.consentGivenAt} nameHint={phone} formNote={false}>
              {mode === 'edit' && athlete && props.onDeleted && (
                <DeleteAthleteSection athlete={athlete} t={t} onBusyChange={setDeleting}
                  onDelete={(cancelOpenCombineDay) => useAthleteStore.getState().deleteAthlete(athlete.id, { cancelOpenCombineDay })}
                  onDeleted={() => props.onDeleted(athlete)} />
              )}
            </AthleteForm>
          </div>
          {phone ? (
            <footer className="af-foot af-foot--phone">
              {mode === 'add' && <FormNote name={name} t={t} />}
              {saveButton}
            </footer>
          ) : (
            <footer className="af-foot">
              {mode === 'add' && <FormNote name={name} t={t} />}
              <span className="af-sp" />
              <Button variant="text" onClick={cancel} disabled={busy}>{k('cancel')}</Button>
              {saveButton}
            </footer>
          )}
        </form>
      </VhThemeProvider>
    </Dialog>
  );
}
