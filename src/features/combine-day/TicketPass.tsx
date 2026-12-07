import { AthleteDot, VhIcon } from '../../components/vh';
import type { AthleteView } from '../../domain/athlete';
import { shortDate } from '../../domain/dates';
import type { Translate } from '../scorecard/translate';

import { stubParts, whenText } from './copy';
import type { CombineDayTicket } from './types';

export interface TicketPassProps {
  ticket: CombineDayTicket;
  athlete: AthleteView & { name: string };
  /** booked: the pass; moved: date struck through and "Asked to move"; pending: greyed, results on their way. */
  variant: 'booked' | 'moved' | 'pending';
  /** Reschedule and Cancel (booked), Cancel (moved). */
  onReschedule?: () => void;
  onCancel?: () => void;
  t: Translate;
}

/**
 * The brand-book pass, stacked ("Admit one athlete": where, athlete, when, events, with the stub below). The ticket of
 * one athlete on their Combine Day card. After the start time the actions go and the pass greys.
 */
export function TicketPass({ ticket, athlete, variant, onReschedule, onCancel, t }: TicketPassProps) {
  const k = (key: string, options?: Record<string, unknown>) => t(`combineDay.ticket.${key}`, options);
  const when = whenText(ticket);
  const stub = stubParts(ticket);
  const age = athlete.age !== null ? `${athlete.name}, ${athlete.age}` : athlete.name;

  if (variant === 'pending') {
    const date = ticket.scheduledOn ? shortDate(ticket.scheduledOn) : '';
    const place = ticket.placeName ? k('pendingPlace', { place: ticket.placeName }) : '';
    const whenLong = when ?? date;
    return (
      <section className="cd-tk cd-tk--pending" aria-label={k('pendingAria')}>
        <div className="cd-tk__main">
          <p className="cd-tk__ov"><VhIcon name="ticket" />{k('pendingKicker', { date })}</p>
          <h4>{k('pendingTitle')}</h4>
          <p className="cd-tk__msg">{k('pendingText', { when: whenLong, place })}</p>
        </div>
        {stub && <Stub stub={stub} icon="clock" />}
      </section>
    );
  }

  const moved = variant === 'moved';
  return (
    <section className={moved ? 'cd-tk cd-tk--moved' : 'cd-tk'} aria-label={k('title')}>
      <div className="cd-tk__main">
        <p className="cd-tk__ov"><VhIcon name="ticket" />{k('kicker', { state: moved ? k('stateMove') : k('stateBooked') })}</p>
        <h4>{k('title')}</h4>
        <dl className="cd-tk__rows">
          <div>
            <dt>{k('where')}</dt>
            <dd>{ticket.placeName ?? k('placeTba')}{ticket.placeAddress && <small>{ticket.placeAddress}</small>}</dd>
          </div>
          <div>
            <dt>{k('athlete')}</dt>
            <dd><AthleteDot colour={athlete.colour} /> {age}</dd>
          </div>
          <div>
            <dt>{k('when')}</dt>
            <dd>{moved ? <><s>{when}</s><span className="cd-tk__mv"><VhIcon name="reschedule" />{k('moved')}</span></> : when}</dd>
          </div>
          <div>
            <dt>{k('events')}</dt>
            <dd>{k('eventsValue')}</dd>
          </div>
        </dl>
        <div className="cd-tk__acts">
          {!moved && onReschedule && (
            <button type="button" className="cd-btn cd-btn--line" onClick={onReschedule} aria-label={k('rescheduleAria', { name: athlete.name })}>
              <VhIcon name="reschedule" />{k('reschedule')}
            </button>
          )}
          {onCancel && (
            <button type="button" className="cd-link" onClick={onCancel} aria-label={k('cancelAria', { name: athlete.name })}>{k('cancel')}</button>
          )}
        </div>
      </div>
      {stub && <Stub stub={stub} bars={!moved} />}
    </section>
  );
}

function Stub({ stub, bars = false, icon }: { stub: NonNullable<ReturnType<typeof stubParts>>; bars?: boolean; icon?: 'clock' }) {
  return (
    <div className="cd-tk__stub" aria-hidden="true">
      <span className="cd-tk__wd">{stub.weekday}</span>
      <span className="cd-tk__d">{stub.day}</span>
      <span className="cd-tk__m">{stub.month}</span>
      <span className="cd-tk__tm">{stub.time}</span>
      {bars && <span className="cd-tk__bar" />}
      {icon && <span className="cd-tk__done"><VhIcon name={icon} /></span>}
    </div>
  );
}
