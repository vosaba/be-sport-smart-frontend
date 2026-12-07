import Button from '@mui/material/Button';
import { useMemo, useState } from 'react';

import { combineDayStaffApi } from '../../../api/combineDayStaff';
import { Switch, VhIcon } from '../../../components/vh';
import { now } from '../../../domain/clock';
import type { StaffTicket } from '../../../domain/combineDayStaff';
import { isoDate } from '../../../domain/dates';
import { apiErrorMessage, apiErrorParts } from '../../../helpers/apiErrors';
import { useMeasureHelpers } from '../../../hooks/useMeasureHelpers';
import { useStaticTranslation } from '../../../hooks/UseTranslation';

import { AthleteLine } from './AthleteLine';
import {
  checkForm, facilityLimits, filledCount, initialResultsForm, limitsText, type MeasureLimit, rangeText, type ResultRow, type ResultsFormState, type RowProblem,
  serverFieldTarget, toSaveInput,
} from './resultsForm';
import { StaffDialog, StaffField, StaffNote } from './StaffDialog';
import { visitLine } from './staffFormat';
import { useStaffSubmit } from './useStaffSubmit';

export interface ResultsDialogProps {
  ticket: StaffTicket;
  onClose: () => void;
  onDone: (message: string) => void;
  /** The ticket changed under the form (or is gone): the page refetches. */
  onStale: () => void;
}

const STALE_CODES = new Set(['TicketNotBooked', 'CombineDayAthleteRemoved', 'CombineDayResultsChanged']);

/**
 * Enter or correct a ticket's coach results (p10 A "Enter results", G5-C7): three inputs with their unit and limits from
 * `GetAvailableMeasures({ includeFacility: true })`, a "Didn't test" switch each, and the day measured. A partial save
 * stores what is filled and the parent hears nothing; the save that fills all three completes the ticket.
 */
export function ResultsDialog({ ticket, onClose, onDone, onStale }: ResultsDialogProps) {
  const { t } = useStaticTranslation();
  const k = (key: string, options?: Record<string, unknown>) => t(`combineDayStaff.results.${key}`, options);
  const helpers = useMeasureHelpers();
  const limits = useMemo(() => facilityLimits(helpers.measures), [helpers.measures]);
  const ready = helpers.status === 'ready' && limits.length > 0;

  if (!ready) {
    return (
      <StaffDialog title={k('title')} onClose={onClose} onSubmit={() => undefined} submitLabel={k('submit')} submitColor="gold" submitDisabled
        error={helpers.status === 'error' ? t('combineDayStaff.results.limitsFailed') : null}>
        {helpers.status === 'error' ? (
          <Button variant="outlined" onClick={helpers.retry} className="cda-retry">{t('combineDayStaff.retry')}</Button>
        ) : (
          <p role="status">{k('loadingLimits')}</p>
        )}
      </StaffDialog>
    );
  }
  return <ResultsForm ticket={ticket} limits={limits} onClose={onClose} onDone={onDone} onStale={onStale} />;
}

interface ResultsFormProps extends ResultsDialogProps {
  limits: MeasureLimit[];
}

function ResultsForm({ ticket, limits, onClose, onDone, onStale }: ResultsFormProps) {
  const { t } = useStaticTranslation();
  const k = (key: string, options?: Record<string, unknown>) => t(`combineDayStaff.results.${key}`, options);
  const { label, icon } = useMeasureHelpers();
  const [form, setForm] = useState<ResultsFormState>(() => initialResultsForm(ticket, limits, isoDate(now())));
  const [tried, setTried] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [serverRows, setServerRows] = useState<Record<string, string>>({});
  const [serverDay, setServerDay] = useState<string | null>(null);
  const { busy, run } = useStaffSubmit();

  const check = checkForm(form, limits, ticket);
  const saved = ticket.results.entered;
  const needed = limits.length;
  const filled = filledCount(form, limits);
  const completed = ticket.status === 'Completed';

  const rowMessage = (limit: MeasureLimit, problem: RowProblem): string => {
    if (problem === 'range') return rangeText(limit, (key, options) => t(key, options));
    if (problem === 'cleared') return t('apiErrors.combineDayResultsInvalid_Missing');
    return k('notANumber');
  };

  const change = (measure: string, patch: Partial<ResultRow>) => {
    setForm((f) => ({ ...f, rows: f.rows.map((r) => (r.measure === measure ? { ...r, ...patch } : r)) }));
    setServerRows((e) => ({ ...e, [measure]: '' }));
  };

  const submit = async () => {
    setBanner(null);
    setTried(true);
    setServerRows({});
    setServerDay(null);
    if (!check.ok) {
      setBanner(check.empty && Object.keys(check.rows).length === 0 && !check.measuredOn ? k('nothingToSave') : k('fixValues'));
      return;
    }
    const input = toSaveInput(ticket.id, form, limits);
    const result = await run(() => combineDayStaffApi.saveResults(input));
    if (result.ok) {
      const done = result.value.tickets.find((x) => x.id === ticket.id);
      const entered = done?.results.entered ?? filled;
      onDone(done?.status === 'Completed' && !completed
        ? k('doneComplete', { name: ticket.athlete?.name ?? '' })
        : k('doneSaved', { entered, needed: done?.results.needed ?? needed }));
      return;
    }
    const message = apiErrorMessage(result.error, (key, o) => t(key, o));
    const target = serverFieldTarget(result.error, input.results);
    if (target.measure) setServerRows({ [target.measure]: message });
    if (target.measuredOn) setServerDay(message);
    setBanner(target.measure || target.measuredOn ? k('fixValues') : message);
    const { code, kind } = apiErrorParts(result.error);
    if ((code && STALE_CODES.has(code)) || kind === 'notFound') onStale();
  };

  return (
    <StaffDialog title={completed ? k('titleEdit') : k('title')} onClose={onClose} onSubmit={() => void submit()} busy={busy}
      submitLabel={k('submit')} submitIcon="check" submitColor="gold" error={banner}>
      <p className="cda-who">
        <AthleteLine athlete={ticket.athlete} />
        {ticket.scheduledOn && <> · {visitLine(ticket)}</>}{ticket.placeName && <> · {ticket.placeName}</>}
      </p>
      <StaffField label={k('measuredOn')} hint={k('measuredOnHint')} error={serverDay ?? (tried && check.measuredOn ? t('apiErrors.combineDayMeasuredOnInvalid_Format') : null)}>
        {({ inputId, describedBy, invalid }) => (
          <input id={inputId} type="date" className={`af-input${invalid ? ' af-input--err' : ''}`} value={form.measuredOn} aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            onChange={(e) => {
              setForm((f) => ({ ...f, measuredOn: e.target.value }));
              setServerDay(null);
            }} />
        )}
      </StaffField>
      <div className="cda-res">
        {form.rows.map((row) => {
          const limit = limits.find((l) => l.name === row.measure) as MeasureLimit;
          const name = label(row.measure);
          const problem = tried ? check.rows[row.measure] : undefined;
          const error = serverRows[row.measure] || (problem ? rowMessage(limit, problem) : '');
          const errId = `cda-err-${row.measure}`;
          return (
            <div key={row.measure} className={`cda-res__row${row.dnt ? ' cda-res__row--off' : ''}`} data-measure={row.measure}>
              <span className="cda-res__nm">
                <VhIcon name={icon(row.measure)} size={24} />
                <b>{name}</b>
                <small>{limitsText(limit, (key, options) => t(key, options))}</small>
              </span>
              <div className={`cda-unit${error ? ' cda-unit--err' : ''}`}>
                <input type="text" inputMode="decimal" autoComplete="off" value={row.text} placeholder="—" disabled={row.dnt}
                  aria-label={k('inputLabel', { name, unit: limit.unit })} aria-invalid={error ? true : undefined} aria-describedby={error ? errId : undefined}
                  onChange={(e) => change(row.measure, { text: e.target.value })} />
                <span className="cda-unit__u" aria-hidden="true">{limit.unit}</span>
              </div>
              <label className="cda-dnt">
                <Switch checked={row.dnt} label={k('dntLabel', { name })} onChange={(on) => change(row.measure, { dnt: on, text: on ? '' : row.text })} />
                <span>{k('dnt')}</span>
              </label>
              {error && <span className="cda-res__err" id={errId}><VhIcon name="info" />{error}</span>}
            </div>
          );
        })}
      </div>
      {completed
        ? <StaffNote>{k('noteCorrection')}</StaffNote>
        : filled === needed
          ? <StaffNote tone="green"><b>{k('noteAllLead', { needed })}</b> {k('noteAll')}</StaffNote>
          : <StaffNote><b>{k('noteSavedLead', { entered: saved, needed })}</b> {k('notePartial')}</StaffNote>}
      <p className="cda-fine">{k('fine')}</p>
    </StaffDialog>
  );
}
