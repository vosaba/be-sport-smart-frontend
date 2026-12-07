import { useId } from 'react';

import { AthleteAvatar, athleteColourStyle, LetterPatch, type PatchState, VhIcon } from '../../components/vh';
import type { VhIconName } from '../../components/vh/VhIcon';
import type { AthleteView, LatestValue } from '../../domain/athlete';
import { isoDate, shortDate } from '../../domain/dates';
import { pronounsFor } from '../../domain/pronouns';
import { useSportName } from '../../hooks/useSportName';
import type { FamilyResults } from '../../stores/athleteSource';
import { useAthleteCard } from '../family/useAthleteCard';
import type { Translate } from '../scorecard/translate';

import { type AthleteCombineDay, type AthleteCombineDayKind, useAthleteCombineDay } from './combineDayStatus';
import { cardLine, daysText } from './copy';
import { ResultsBox } from './ResultsBox';
import { TicketPass } from './TicketPass';
import { COMBINE_DAY_MEASURES, type TicketResultValue } from './types';

export interface CardActions {
  /** Reschedule (a ticket with a date) or "Change preferred days" (a request). */
  onReschedule: (state: AthleteCombineDay) => void;
  onCancel: (state: AthleteCombineDay) => void;
  onRequestAgain: (athleteId: string) => void;
  onSeeCard: (athleteId: string) => void;
}

export interface AthleteCombineCardProps {
  athlete: AthleteView & { name: string };
  family: FamilyResults;
  ticked: boolean;
  /** The card's tick box is off while a send is running. */
  busy: boolean;
  onToggle: (athleteId: string) => void;
  actions: CardActions;
  phone: boolean;
  measure: { label: (m: string) => string; unit: (m: string) => string; icon: (m: string) => VhIconName };
  t: Translate;
}

const BADGE_ICON: Record<AthleteCombineDayKind, VhIconName> = {
  none: 'ticket', requested: 'ticket', inTouch: 'mail', askedToMove: 'reschedule', booked: 'calendar', resultsPending: 'stopwatch',
  results: 'check', cancelled: 'cancel',
};

/** Coach values for the results box: the ticket's own results, else the athlete's coach-stamped latest values. */
function resultValues(ticketValues: TicketResultValue[] | undefined, latest: Record<string, LatestValue> | undefined): TicketResultValue[] {
  if (ticketValues && ticketValues.length > 0) return ticketValues;
  if (!latest) return [];
  return COMBINE_DAY_MEASURES.flatMap((m) => {
    const v = latest[m];
    return v?.source === 'Coach' ? [{ measure: m, value: v.value, didntTest: v.notation === 'DidntTest', measuredOn: v.measuredOn }] : [];
  });
}

/**
 * One athlete's Combine Day card (p09 option C), in the athlete's colour like the Family cards: who they are and where
 * Combine Day stands for them, the T patch and sharpness (what the three timed events would add), then by state: a tick
 * box, the request, the ticket, "results on their way", the results, or the cancelled note.
 */
export function AthleteCombineCard({ athlete, family, ticked, busy, onToggle, actions, phone, measure, t }: AthleteCombineCardProps) {
  const { name } = athlete;
  const state = useAthleteCombineDay(athlete.id);
  const card = useAthleteCard(athlete, family);
  const { sportName } = useSportName();
  const headingId = useId();
  const k = (key: string, options?: Record<string, unknown>) => t(`combineDay.card.${key}`, options);
  const { kind, ticket, request } = state;
  const sport = athlete.plays[0] ? sportName(athlete.plays[0].sport) : null;
  const facilityPoints = Math.max(0, 100 - card.homeMax);
  const tPatch: PatchState = card.patches?.T ?? 'notStarted';
  const waiting = kind === 'requested' || kind === 'inTouch' || kind === 'askedToMove' || kind === 'booked' || kind === 'resultsPending';
  const earned = kind === 'results' || tPatch === 'earned';
  const loadingSharpness = card.status === 'loading' && card.sharpness === 0;
  const possessive = pronounsFor(athlete.gender).possessive;

  const dateOf = (iso: string | null | undefined) => (iso ? shortDate(iso) : '');
  const cancelledOn = ticket?.cancelledAt ? shortDate(isoDate(new Date(ticket.cancelledAt))) : '';
  const badge = (() => {
    switch (kind) {
      case 'booked': return ticket?.scheduledOn ? k('badge.booked', { date: dateOf(ticket.scheduledOn) }) : k('badge.bookedNoDate');
      case 'resultsPending': return ticket?.scheduledOn ? k('badge.measured', { date: dateOf(ticket.scheduledOn) }) : k('badge.measuredNoDate');
      case 'cancelled': return cancelledOn ? k('badge.cancelled', { date: cancelledOn }) : k('badge.cancelledNoDate');
      default: return k(`badge.${kind}`);
    }
  })();

  const tSub = earned ? k('tEarned') : waiting ? k('tWaiting') : k('tNone');
  const requestLine = request
    ? k('requestedLine', { date: dateOf(request.requestedOn), zip: request.zip, days: daysText(request.preferredDays), phone: request.phone })
    : '';

  const pick = (
    <label className={ticked ? 'cd-pick cd-pick--on' : 'cd-pick'}>
      <input type="checkbox" className="cd-pick__input" aria-label={k('pick', { name })} checked={ticked} disabled={busy} onChange={() => onToggle(athlete.id)} />
      <span className="cd-pick__box" aria-hidden="true" />
      <span>
        <b>{ticked ? k('pickOn') : k('pick', { name })}</b>
        <small>{ticked ? k('pickOnSub', { name }) : k('pickSub')}</small>
      </span>
    </label>
  );

  let body;
  switch (kind) {
    case 'none':
      body = (
        <>
          <p className="cd-card__p">
            {k('addsLead')}<b>{k('addsStrong', { points: facilityPoints })}</b>{k('addsTail', { name })}
          </p>
          {pick}
        </>
      );
      break;
    case 'requested':
      body = (
        <>
          <p className="cd-card__p cd-card__head"><b>{k('requestedHead')}</b></p>
          <p className="cd-note"><VhIcon name="info" /><span>{requestLine}</span></p>
        </>
      );
      break;
    case 'inTouch':
      body = (
        <>
          <p className="cd-card__p cd-card__head"><b>{k('inTouchHead')}</b></p>
          <p className="cd-note"><VhIcon name="info" /><span>{k('inTouchLine')}</span></p>
          <p className="cd-fine">{requestLine}</p>
        </>
      );
      break;
    case 'askedToMove':
    case 'booked':
    case 'resultsPending':
      body = ticket && (
        <TicketPass ticket={ticket} athlete={athlete} t={t}
          variant={kind === 'booked' ? 'booked' : kind === 'askedToMove' ? 'moved' : 'pending'}
          onReschedule={kind === 'booked' ? () => actions.onReschedule(state) : undefined}
          onCancel={kind === 'resultsPending' ? undefined : () => actions.onCancel(state)} />
      );
      break;
    case 'results': {
      const values = resultValues(ticket?.results?.values, family.latestById[athlete.id]);
      const measuredOn = ticket?.results?.measuredOn ?? ticket?.scheduledOn ?? null;
      body = (
        <section className="cd-res" aria-labelledby={`${headingId}-res`}>
          <p className="cd-tk__ov cd-tk__ov--ok"><VhIcon name="ticket" />{t('combineDay.results.kicker')}</p>
          <h4 id={`${headingId}-res`}>{t('combineDay.results.title', { name })}</h4>
          {values.length > 0 && <ResultsBox values={values} label={measure.label} unit={measure.unit} icon={measure.icon} t={t} />}
          <p className="cd-fine">
            {measuredOn
              ? t('combineDay.results.note', { date: shortDate(measuredOn), possessive })
              : t('combineDay.results.noteNoDate', { possessive })}
          </p>
          <button type="button" className="cd-btn cd-btn--navy" onClick={() => actions.onSeeCard(athlete.id)}>
            <VhIcon name="scorecard" />{t('combineDay.results.seeCard', { name })}<VhIcon name="arrow-right" />
          </button>
        </section>
      );
      break;
    }
    case 'cancelled':
      body = (
        <>
          <p className="cd-card__p">
            <b>{cancelledOn ? t('combineDay.card.cancelledHead', { date: cancelledOn }) : t('combineDay.card.cancelledHeadNoDate')}</b>{' '}
            {ticket?.cancelReason ? t(`combineDay.cancelledWhy.${ticket.cancelReason}`) : ''}
          </p>
          {ticked && pick}
        </>
      );
      break;
  }

  const footer = (() => {
    if (kind === 'requested' || kind === 'inTouch') {
      return (
        <footer className="cd-card__foot">
          <button type="button" className="cd-link" onClick={() => actions.onReschedule(state)}><VhIcon name="reschedule" />{k('changeDays')}</button>
          <button type="button" className="cd-link" onClick={() => actions.onCancel(state)}>{k('cancelRequest')}</button>
        </footer>
      );
    }
    if (kind === 'cancelled' && !ticked) {
      return (
        <footer className="cd-card__foot">
          <button type="button" className="cd-link" onClick={() => actions.onRequestAgain(athlete.id)} aria-label={k('requestAgainAria', { name })}>
            {k('requestAgain')}
          </button>
        </footer>
      );
    }
    return null;
  })();

  const showT = !phone || kind === 'none' || kind === 'results';

  return (
    <article className={`cd-card cd-card--${kind}`} style={athleteColourStyle(athlete.colour)} aria-labelledby={headingId}
      data-athlete-id={athlete.id} data-kind={kind}>
      <header className="cd-card__head-bar">
        <AthleteAvatar name={name} colour={athlete.colour} size={phone ? 'lg' : 'xl'} />
        <div className="cd-card__who">
          <h3 id={headingId}>{name}</h3>
          <p>{cardLine(athlete.age, phone ? null : sport, t)}</p>
        </div>
        <span className={`cd-badge cd-badge--${kind}`}><VhIcon name={BADGE_ICON[kind]} />{badge}</span>
      </header>
      <div className="cd-card__body">
        {showT && (
          <div className="cd-t">
            <LetterPatch letter="T" state={earned ? 'earned' : waiting ? 'requested' : 'notStarted'} size="lg" />
            <div>
              <b>{k('eventT')}</b>
              <small>{tSub}</small>
            </div>
            <span className="cd-sharp" aria-label={k('sharpness', { value: card.sharpness })}>
              <b>{loadingSharpness ? '–' : card.sharpness}</b>{k('outOf')}
            </span>
          </div>
        )}
        {body}
      </div>
      {footer}
    </article>
  );
}
