import { useState } from 'react';

import type { AthleteView } from '../../domain/athlete';
import { apiErrorMessage } from '../../helpers/apiErrors';
import { useCombineDayStore } from '../../stores/CombineDayStore';
import { AccountDialog } from '../family/account/AccountDialog';
import type { Translate } from '../scorecard/translate';

import { namesText } from './copy';
import { DayChips } from './DayChips';
import { ticketGroup } from './ticketGroup';
import type { CombineDayRequest, CombineDayTicket, Day } from './types';

export interface RescheduleDialogProps {
  request: CombineDayRequest;
  ticket: CombineDayTicket;
  /** The family, to name the athletes. */
  athletes: readonly AthleteView[];
  onClose: () => void;
  t: Translate;
}

/** A radio row (design `rad`): used for "everyone / just" here and the cancel reasons in CancelDialog. */
export function RadioRow({ name, value, checked, onSelect, children }: { name: string; value: string; checked: boolean; onSelect: () => void; children: React.ReactNode }) {
  return (
    <label className={checked ? 'cd-rad cd-rad--on' : 'cd-rad'}>
      <input type="radio" name={name} value={value} checked={checked} onChange={onSelect} />
      <span className="cd-rad__dot" aria-hidden="true" />
      <span>{children}</span>
    </label>
  );
}

/**
 * "Ask to move Mia's Combine Day" (a ticket with a date), or "Change Mia's preferred days" (a request nobody has
 * dated yet). It is a request: staff call back (AskCombineDayReschedule). With two athletes on the visit it asks who.
 */
export function RescheduleDialog({ request, ticket, athletes, onClose, t }: RescheduleDialogProps) {
  const k = (key: string, options?: Record<string, unknown>) => t(`combineDay.reschedule.${key}`, options);
  const hasDate = ticket.scheduledOn !== null;
  const group = ticketGroup(request, ticket);
  const nameOf = (athleteId: string | null) => athletes.find((a) => a.id === athleteId)?.name ?? '';
  const name = nameOf(ticket.athleteId);
  const [who, setWho] = useState<'everyone' | 'just'>('just');
  const [days, setDays] = useState<Day[]>([...request.preferredDays]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Days are optional when moving a dated visit; a request without a date is about the days, so one is needed.
  const needDays = !hasDate;
  const valid = !needDays || days.length > 0;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const ids = who === 'everyone' ? group.map((g) => g.id) : [ticket.id];
      await useCombineDayStore.getState().askReschedule(request.id, ids, days.length > 0 ? days : undefined);
      onClose();
    } catch (e) {
      setError(apiErrorMessage(e, t));
      setBusy(false);
    }
  };

  return (
    <AccountDialog title={hasDate ? k('title', { name }) : k('titleDays', { name })} onClose={onClose} onSubmit={() => void submit()}
      submitLabel={hasDate ? k('submit') : k('submitDays')} submitIcon="check" submitDisabled={!valid} busy={busy}
      cancelLabel={hasDate ? k('keep') : k('keepDays')} closeLabel={k('close')} error={error}>
      <p className="cd-dlg__p">{hasDate ? k('text') : k('textDays')}</p>
      {group.length > 1 && (
        <div className="cd-rads" role="radiogroup" aria-label={k('who')}>
          <RadioRow name="cd-who" value="everyone" checked={who === 'everyone'} onSelect={() => setWho('everyone')}>
            {k(hasDate ? 'everyone' : 'everyoneRequest', { names: namesText(group.map((g) => nameOf(g.athleteId)), t) })}
          </RadioRow>
          <RadioRow name="cd-who" value="just" checked={who === 'just'} onSelect={() => setWho('just')}>{k('just', { name })}</RadioRow>
        </div>
      )}
      <div className="cd-dlg__field">
        <span className="cd-label" id="cd-resched-days">
          {k('days')}{!needDays && <span className="cd-opt">{k('optional')}</span>}
        </span>
        <DayChips value={days} onChange={setDays} label={k('days')} describedBy="cd-resched-hint" />
        <span className="cd-hint" id="cd-resched-hint">{k('daysHint')}</span>
      </div>
    </AccountDialog>
  );
}
