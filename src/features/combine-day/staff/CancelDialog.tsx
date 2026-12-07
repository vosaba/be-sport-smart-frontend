import { useState } from 'react';

import { combineDayStaffApi } from '../../../api/combineDayStaff';
import type { StaffCancelReason, StaffRequest } from '../../../domain/combineDayStaff';
import { apiErrorMessage, apiErrorParts } from '../../../helpers/apiErrors';
import { useStaticTranslation } from '../../../hooks/UseTranslation';

import { AthleteLine } from './AthleteLine';
import { StaffDialog, StaffNote } from './StaffDialog';
import { openTickets } from './staffFormat';
import { useStaffSubmit } from './useStaffSubmit';

const REASONS: StaffCancelReason[] = ['NotInArea', 'CouldNotReach', 'Other'];

export interface CancelDialogProps {
  request: StaffRequest;
  /** One ticket only (its row on Upcoming); otherwise every open ticket of the request. */
  ticketId?: string;
  onClose: () => void;
  onDone: (message: string) => void;
  onStale: () => void;
}

/** Cancel tickets: which athletes, one of three reasons, and the line the parent will read (p10 A "Cancel"). */
export function CancelDialog({ request, ticketId, onClose, onDone, onStale }: CancelDialogProps) {
  const { t } = useStaticTranslation();
  const k = (key: string, options?: Record<string, unknown>) => t(`combineDayStaff.cancel.${key}`, options);
  const tickets = openTickets(request).filter((x) => !ticketId || x.id === ticketId);
  const [ticked, setTicked] = useState<string[]>(() => tickets.map((x) => x.id));
  const [reason, setReason] = useState<StaffCancelReason>('NotInArea');
  const [banner, setBanner] = useState<string | null>(null);
  const { busy, run } = useStaffSubmit();
  const toggle = (id: string) => setTicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const submit = async () => {
    setBanner(null);
    if (ticked.length === 0) return;
    const result = await run(() => combineDayStaffApi.cancel(request.id, ticked, reason));
    if (result.ok) {
      onDone(k('done', { count: ticked.length }));
      return;
    }
    setBanner(apiErrorMessage(result.error, (key, o) => t(key, o)));
    const { code, kind } = apiErrorParts(result.error);
    if (code === 'TicketNotOpen' || kind === 'notFound') onStale();
  };

  return (
    <StaffDialog title={k('title')} onClose={onClose} onSubmit={() => void submit()} busy={busy} submitLabel={k('submit')} submitIcon="cancel"
      submitColor="secondary" submitDisabled={ticked.length === 0} error={banner}>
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
      </fieldset>
      <fieldset className="cda-fieldset">
        <legend className="af-label">{k('reason')}</legend>
        <div className="cda-checks">
          {REASONS.map((r) => (
            <label key={r} className="af-check">
              <input type="radio" name="cancel-reason" className="cda-rad" value={r} checked={reason === r} onChange={() => setReason(r)} />
              <span><b>{k(`reasons.${r}`)}</b></span>
            </label>
          ))}
        </div>
      </fieldset>
      <StaffNote>{k('parentReads', { line: k(`lines.${reason}`) })}</StaffNote>
    </StaffDialog>
  );
}
