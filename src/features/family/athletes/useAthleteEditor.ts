// What the athlete dialog (G4-C3) and the first-athlete page (G4-C4) share: the editor's inputs (catalogue, taken
// colours, today, profile points) and the save with its server message.
import useMediaQuery from '@mui/material/useMediaQuery';
import { useCallback, useMemo, useRef, useState } from 'react';

import { isSaveError, toSaveError } from '../../../api/errors';
import type { Athlete } from '../../../domain/athlete';
import { now } from '../../../domain/clock';
import { useSportName } from '../../../hooks/useSportName';
import { useStaticTranslation } from '../../../hooks/UseTranslation';
import { useAthleteStore } from '../../../stores/AthleteStore';
import { useMeasures } from '../../../stores/MeasuresStore';
import { useSportCatalog } from '../../../stores/SportCatalogStore';
import type { Translate } from '../../scorecard/translate';
import { PHONE_QUERY } from '../../shell/useShell';

import { type AthleteFormMode, type AthleteFormValues, takenColours, toAthleteInput } from './athleteFormSchema';
import { CONSENT_VERSION } from './consent';
import { profilePoints } from './previewModel';
import { saveErrorMessage } from './serverErrors';
import { useMonthNames } from './useAthleteForm';

/** The editor's inputs. `athleteId` (edit) leaves that athlete's own colour out of the taken ones. */
export function useEditorInputs(athleteId?: string) {
  const { t: ts, i18n } = useStaticTranslation();
  const t: Translate = useCallback((key, options) => ts(key, options ?? {}) as string, [ts]);
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const { catalogue, total } = useSportCatalog();
  const names = useSportName();
  const athletes = useAthleteStore((s) => s.athletes);
  const today = useMemo(() => now(), []);
  const monthNames = useMonthNames(i18n.resolvedLanguage);
  const taken = useMemo(() => takenColours(athletes, athleteId), [athletes, athleteId]);
  const { measures } = useMeasures();
  const profile = useMemo(() => profilePoints(measures), [measures]);
  return { t, phone, catalogue, total, names, today, monthNames, taken, profile };
}

export interface UseSaveAthleteOptions {
  mode: AthleteFormMode;
  athlete?: Athlete;
  t: Translate;
  names: Parameters<typeof saveErrorMessage>[2];
  onSaved: (athlete: Athlete) => void;
}

/**
 * CreateAthlete (with the consent version) or UpdateAthlete. A refused save keeps the form, shows the server's message
 * at the top (`alertRef`, focused) and scrolls `bodyRef` there.
 */
export function useSaveAthlete({ mode, athlete, t, names, onSaved }: UseSaveAthleteOptions) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);

  const save = async (values: AthleteFormValues) => {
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
        alertRef.current?.scrollIntoView?.({ block: 'nearest' });
        alertRef.current?.focus();
      }, 0);
    }
  };

  return { save, saving, serverError, bodyRef, alertRef };
}
