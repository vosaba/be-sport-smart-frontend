import { useState } from 'react';

import { combineDayStaffApi } from '../../../api/combineDayStaff';
import type { StaffRequest } from '../../../domain/combineDayStaff';
import { apiErrorMessage, apiErrorParts } from '../../../helpers/apiErrors';
import { useStaticTranslation } from '../../../hooks/UseTranslation';

import { AthleteLine } from './AthleteLine';
import { StaffDialog, StaffField, StaffNote } from './StaffDialog';
import { bookableTickets, movableTickets } from './staffFormat';
import { useStaffSubmit } from './useStaffSubmit';

export const PLACE_NAME_MAX = 100;
export const PLACE_ADDRESS_MAX = 200;

/** The zones a venue is likely in; the configured default and the ticket's own zone are added when they are not here. */
const COMMON_ZONES = [
  'America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu',
];

type Field = 'scheduledOn' | 'startTime' | 'timeZoneId' | 'placeName' | 'placeAddress';

export interface ConfirmDialogProps {
  request: StaffRequest;
  /** book: tickets without a date (first confirmation); move: tickets that have one. */
  mode: 'book' | 'move';
  /** One ticket only (its row on Upcoming); otherwise every ticket of the request that fits the mode. */
  ticketId?: string;
  defaultTimeZoneId: string;
  onClose: () => void;
  /** The request changed (or is stale): the page refetches and says what was done. */
  onDone: (message: string) => void;
  onStale: () => void;
}

/** Book the tickets, or move them: one form (p10 A "Book" and "Move"), the note under it says what the parent gets. */
export function ConfirmDialog({ request, mode, ticketId, defaultTimeZoneId, onClose, onDone, onStale }: ConfirmDialogProps) {
  const { t } = useStaticTranslation();
  const k = (key: string, options?: Record<string, unknown>) => t(`combineDayStaff.confirm.${key}`, options);
  const tickets = (mode === 'book' ? bookableTickets(request) : movableTickets(request)).filter((x) => !ticketId || x.id === ticketId);
  const first = mode === 'move' ? tickets[0] : undefined;

  const [ticked, setTicked] = useState<string[]>(() => tickets.map((x) => x.id));
  const [values, setValues] = useState<Record<Field, string>>({
    scheduledOn: first?.scheduledOn ?? '',
    startTime: first?.startTime ?? '',
    timeZoneId: first?.timeZoneId ?? defaultTimeZoneId,
    placeName: first?.placeName ?? '',
    placeAddress: first?.placeAddress ?? '',
  });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const { busy, run } = useStaffSubmit();

  const zones = [...new Set([defaultTimeZoneId, ...COMMON_ZONES, values.timeZoneId].filter(Boolean))];
  const set = (field: Field, value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };
  const toggle = (id: string) => setTicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const check = (): Partial<Record<Field, string>> => {
    const found: Partial<Record<Field, string>> = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(values.scheduledOn)) found.scheduledOn = t('apiErrors.combineDayDateInvalid');
    if (!/^\d{2}:\d{2}$/.test(values.startTime)) found.startTime = t('apiErrors.combineDayStartTimeInvalid');
    const name = values.placeName.trim();
    const address = values.placeAddress.trim();
    if (name.length < 1 || name.length > PLACE_NAME_MAX) found.placeName = t('apiErrors.combineDayPlaceInvalidMax', { max: PLACE_NAME_MAX });
    if (address.length < 1 || address.length > PLACE_ADDRESS_MAX) found.placeAddress = t('apiErrors.combineDayPlaceInvalidMax', { max: PLACE_ADDRESS_MAX });
    return found;
  };

  const submit = async () => {
    setBanner(null);
    const found = check();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setBanner(k('fixFields'));
      return;
    }
    if (ticked.length === 0) return;
    const result = await run(() => combineDayStaffApi.confirm({
      requestId: request.id, ticketIds: ticked, scheduledOn: values.scheduledOn, startTime: values.startTime, timeZoneId: values.timeZoneId,
      placeName: values.placeName.trim(), placeAddress: values.placeAddress.trim(),
    }));
    if (result.ok) {
      onDone(k(mode === 'book' ? 'doneBook' : 'doneMove', { count: ticked.length }));
      return;
    }
    const { code, data } = apiErrorParts(result.error);
    const message = apiErrorMessage(result.error, (key, o) => t(key, o));
    const field: Partial<Record<string, Field>> = {
      CombineDayDateInvalid: 'scheduledOn', CombineDayStartTimeInvalid: 'startTime', TimeZoneUnknown: 'timeZoneId',
      CombineDayPlaceInvalid: data.field === 'placeAddress' ? 'placeAddress' : 'placeName',
    };
    const target = code ? field[code] : undefined;
    if (target) setErrors({ [target]: message });
    setBanner(target ? k('fixFields') : message);
    if (code === 'TicketNotOpen') onStale();
  };

  return (
    <StaffDialog title={k(mode === 'book' ? 'titleBook' : 'titleMove')} onClose={onClose} onSubmit={() => void submit()} busy={busy}
      submitLabel={k(mode === 'book' ? 'submitBook' : 'submitMove')} submitDisabled={ticked.length === 0}
      error={banner}>
      <fieldset className="cda-fieldset">
        <legend className="af-label">{k('athletes')}</legend>
        <div className="cda-checks">
          {tickets.map((ticket) => (
            <label key={ticket.id} className="af-check">
              <input type="checkbox" className="af-cbx" checked={ticked.includes(ticket.id)} onChange={() => toggle(ticket.id)} />
              <span><AthleteLine athlete={ticket.athlete} /></span>
            </label>
          ))}
        </div>
        <span className="af-hint">{k('athletesHint')}</span>
      </fieldset>
      <div className="cda-2x">
        <StaffField label={k('date')} error={errors.scheduledOn}>
          {({ inputId, describedBy, invalid }) => (
            <input id={inputId} type="date" className={`af-input${invalid ? ' af-input--err' : ''}`} value={values.scheduledOn} aria-describedby={describedBy}
              aria-invalid={invalid || undefined} onChange={(e) => set('scheduledOn', e.target.value)} />
          )}
        </StaffField>
        <StaffField label={k('startTime')} error={errors.startTime}>
          {({ inputId, describedBy, invalid }) => (
            <input id={inputId} type="time" className={`af-input${invalid ? ' af-input--err' : ''}`} value={values.startTime} aria-describedby={describedBy}
              aria-invalid={invalid || undefined} onChange={(e) => set('startTime', e.target.value)} />
          )}
        </StaffField>
      </div>
      <StaffField label={k('timeZone')} error={errors.timeZoneId}>
        {({ inputId, describedBy, invalid }) => (
          <select id={inputId} className="af-select" value={values.timeZoneId} aria-describedby={describedBy} aria-invalid={invalid || undefined}
            onChange={(e) => set('timeZoneId', e.target.value)}>
            {zones.map((zone) => <option key={zone} value={zone}>{zone === defaultTimeZoneId ? k('zoneDefault', { zone }) : zone}</option>)}
          </select>
        )}
      </StaffField>
      <StaffField label={k('placeName')} error={errors.placeName}>
        {({ inputId, describedBy, invalid }) => (
          <input id={inputId} type="text" className={`af-input${invalid ? ' af-input--err' : ''}`} value={values.placeName} maxLength={PLACE_NAME_MAX + 20}
            aria-describedby={describedBy} aria-invalid={invalid || undefined} onChange={(e) => set('placeName', e.target.value)} autoComplete="off" />
        )}
      </StaffField>
      <StaffField label={k('placeAddress')} error={errors.placeAddress}>
        {({ inputId, describedBy, invalid }) => (
          <input id={inputId} type="text" className={`af-input${invalid ? ' af-input--err' : ''}`} value={values.placeAddress} maxLength={PLACE_ADDRESS_MAX + 20}
            aria-describedby={describedBy} aria-invalid={invalid || undefined} onChange={(e) => set('placeAddress', e.target.value)} autoComplete="off" />
        )}
      </StaffField>
      {mode === 'book'
        ? <StaffNote>{k('noteBook')}</StaffNote>
        : <StaffNote tone="gold"><b>{k('noteMoveLead')}</b> {k('noteMove')}</StaffNote>}
    </StaffDialog>
  );
}
