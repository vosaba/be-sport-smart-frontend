import Button from '@mui/material/Button';
import { useEffect, useId, useRef, useState } from 'react';
import { Trans } from 'react-i18next';

import { isSaveError, toSaveError } from '../../../api/errors';
import { VhIcon } from '../../../components/vh';
import type { Athlete } from '../../../domain/athlete';
import { shortDate } from '../../../domain/dates';
import { pronounsFor } from '../../../domain/pronouns';
import type { Translate } from '../../scorecard/translate';

import { combineDayRequestedOn, deleteErrorMessage } from './serverErrors';

export interface DeleteAthleteSectionProps {
  athlete: Athlete;
  /** DeleteAthlete. Rejects with a SaveError. */
  onDelete: (cancelOpenCombineDay: boolean) => Promise<void>;
  /** Called after the delete went through. */
  onDeleted: () => void;
  /** Tells the dialog a delete is running (its buttons wait). */
  onBusyChange?: (busy: boolean) => void;
  t: Translate;
}

/** The Combine Day warning: from GetAthletes (`openCombineDayRequestOn`), or from a `CombineDayOpen` answer. */
type Warning = { requestedOn: string | null } | null;

/**
 * Edit only, at the end of the form: "Delete Mia’s card" with what it removes, the Combine Day warning when Mia has an
 * open request, and an in-place confirm. Delete sends `cancelOpenCombineDay: true` only when the warning was shown.
 * If the server still answers `CombineDayOpen` (a request made since the page loaded), the warning shows and the
 * parent is asked once more; nothing is deleted until then.
 */
export function DeleteAthleteSection({ athlete, onDelete, onDeleted, onBusyChange, t }: DeleteAthleteSectionProps) {
  const k = (key: string, options?: Record<string, unknown>) => t(`family.athletes.delete.${key}`, options);
  const [warning, setWarning] = useState<Warning>(
    athlete.latest.openCombineDayRequestOn ? { requestedOn: athlete.latest.openCombineDayRequestOn } : null,
  );
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const { possessive } = pronounsFor(athlete.gender);
  const name = athlete.name;
  const headingId = useId();
  const questionId = useId();

  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
  }, [confirming]);

  const cancel = () => {
    setConfirming(false);
    setError(null);
    setTimeout(() => openRef.current?.focus(), 0);
  };

  const confirm = async () => {
    setBusy(true);
    onBusyChange?.(true);
    setError(null);
    try {
      await onDelete(warning !== null);
      onDeleted();
    } catch (e) {
      const saveError = isSaveError(e) ? e : toSaveError(e);
      if (saveError.code === 'CombineDayOpen') {
        // Ask once more, now with the warning; the next Delete cancels the request.
        setWarning({ requestedOn: combineDayRequestedOn(saveError) });
        setConfirming(true);
        setTimeout(() => confirmRef.current?.focus(), 0);
      } else {
        setError(deleteErrorMessage(saveError, t));
      }
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  };

  return (
    <section className="af-danger" aria-labelledby={headingId}>
      <h4 id={headingId}><VhIcon name="trash" />{k('title', { name })}</h4>
      <p>{k('text', { possessive })}</p>
      {warning && (
        <div className="af-warn" role={confirming ? 'alert' : undefined}>
          <VhIcon name="ticket" />
          <span>
            <Trans t={t as never} i18nKey={warning.requestedOn ? 'family.athletes.delete.warn' : 'family.athletes.delete.warnNoDate'}
              values={{ name, possessive, date: warning.requestedOn ? shortDate(warning.requestedOn) : '' }} components={{ b: <b /> }} />
          </span>
        </div>
      )}
      {!confirming ? (
        <Button ref={openRef} variant="contained" color="secondary" size="small" startIcon={<VhIcon name="trash" />} onClick={() => setConfirming(true)}>
          {k('button', { name })}
        </Button>
      ) : (
        <div className="af-confirm" role="group" aria-labelledby={questionId}>
          <p id={questionId}><b>{k('confirm', { name })}</b></p>
          <div className="af-confirm-acts">
            <Button variant="text" onClick={cancel} disabled={busy}>{k('cancel')}</Button>
            <Button ref={confirmRef} variant="contained" color="secondary" startIcon={<VhIcon name="trash" />} onClick={confirm} disabled={busy}>
              {busy ? k('deleting') : k('yes')}
            </Button>
          </div>
        </div>
      )}
      {error && <p className="af-err" role="alert">{error}</p>}
    </section>
  );
}
