import { useState } from 'react';

import type { AthleteView } from '../../domain/athlete';
import { apiErrorMessage } from '../../helpers/apiErrors';
import { useCombineDayStore } from '../../stores/CombineDayStore';
import { AccountDialog } from '../family/account/AccountDialog';
import type { Translate } from '../scorecard/translate';

import { namesText, whenText } from './copy';
import { RadioRow } from './RescheduleDialog';
import { ticketGroup } from './ticketGroup';
import type { CombineDayRequest, CombineDayTicket, ParentReason } from './types';

export interface CancelDialogProps {
  request: CombineDayRequest;
  ticket: CombineDayTicket;
  athletes: readonly AthleteView[];
  onClose: () => void;
  t: Translate;
}

const REASONS: readonly ParentReason[] = ['DateDoesntWork', 'NoLongerNeeded', 'Other'];

/**
 * "Cancel Mia's Combine Day?" (or "request", before a date is set): everyone on the date or just this athlete, and an
 * optional reason staff can read (CancelCombineDayTickets). Keeping it is the safe, first-focused way out.
 */
export function CancelDialog({ request, ticket, athletes, onClose, t }: CancelDialogProps) {
  const k = (key: string, options?: Record<string, unknown>) => t(`combineDay.cancel.${key}`, options);
  const group = ticketGroup(request, ticket);
  const nameOf = (athleteId: string | null) => athletes.find((a) => a.id === athleteId)?.name ?? '';
  const name = nameOf(ticket.athleteId);
  const hasDate = ticket.scheduledOn !== null;
  const [who, setWho] = useState<'everyone' | 'just'>('just');
  const [reason, setReason] = useState<ParentReason | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const when = whenText(ticket);
  const text = hasDate && when
    ? (ticket.placeName ? k('text', { when, place: ticket.placeName }) : k('textNoPlace', { when }))
    : k('textRequest');

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const ids = who === 'everyone' ? group.map((g) => g.id) : [ticket.id];
      await useCombineDayStore.getState().cancel(request.id, ids, reason ?? undefined);
      onClose();
    } catch (e) {
      setError(apiErrorMessage(e, t));
      setBusy(false);
    }
  };

  const submitLabel = who === 'everyone' && group.length > 1 ? k('submitAll') : hasDate ? k('submitOne', { name }) : k('submitRequest', { name });

  return (
    <AccountDialog title={hasDate ? k('title', { name }) : k('titleRequest', { name })} onClose={onClose} onSubmit={() => void submit()}
      submitLabel={submitLabel} submitIcon="trash" danger busy={busy} cancelLabel={k('keep')} closeLabel={k('close')} error={error}>
      <p className="cd-dlg__p">{text}</p>
      {group.length > 1 && (
        <div className="cd-rads" role="radiogroup" aria-label={k('title', { name })}>
          <RadioRow name="cd-cancel-who" value="everyone" checked={who === 'everyone'} onSelect={() => setWho('everyone')}>
            {t(hasDate ? 'combineDay.reschedule.everyone' : 'combineDay.reschedule.everyoneRequest', { names: namesText(group.map((g) => nameOf(g.athleteId)), t) })}
          </RadioRow>
          <RadioRow name="cd-cancel-who" value="just" checked={who === 'just'} onSelect={() => setWho('just')}>
            {t('combineDay.reschedule.just', { name })}
          </RadioRow>
        </div>
      )}
      <div className="cd-dlg__field">
        <span className="cd-label">{k('why')}<span className="cd-opt">{k('optional')}</span></span>
        <div className="cd-rads" role="radiogroup" aria-label={k('why')}>
          {REASONS.map((r) => (
            <RadioRow key={r} name="cd-reason" value={r} checked={reason === r} onSelect={() => setReason(r)}>{k(r)}</RadioRow>
          ))}
        </div>
      </div>
    </AccountDialog>
  );
}
