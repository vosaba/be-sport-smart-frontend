import { VhIcon } from '../../../components/vh';
import type { StaffFilter, StaffList, StaffRequest, StaffTicket, StaffTicketRow } from '../../../domain/combineDayStaff';
import { useStaticTranslation } from '../../../hooks/UseTranslation';

import { AthleteLine } from './AthleteLine';
import { type OpenAction, RequestActions, TicketActions } from './StaffActions';
import { contactedOn, createdOn, groupByDay, telHref, ticketChip, visitLine } from './staffFormat';

type T = (key: string, options?: Record<string, unknown>) => string;

function Chip({ ticket, t }: { ticket: StaffTicket; t: T }) {
  const chip = ticketChip(ticket, t);
  return <span className={`cda-chip cda-chip--${chip.kind}`}>{chip.text}</span>;
}

function PhoneGlyph() {
  return (
    <svg className="cda-glyph" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" focusable="false">
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
    </svg>
  );
}

/** The parent's phone as a `tel:` link; staff tap it at the venue. */
export function TelLink({ phone }: { phone: string }) {
  return <a className="cda-tel" href={telHref(phone)}><PhoneGlyph />{phone}</a>;
}

const PARENT_REASON: Record<string, string> = { DateDoesntWork: 'dateDoesntWork', NoLongerNeeded: 'noLongerNeeded', Other: 'other' };

/** The staff note, the parent's cancel reasons and "an athlete was removed", under "Contacted". */
function Notes({ request, t }: { request: StaffRequest; t: T }) {
  const reasons = request.tickets.filter((x) => x.status === 'Cancelled' && x.parentReason && PARENT_REASON[x.parentReason]);
  const removed = request.tickets.some((x) => x.athlete === null);
  return (
    <>
      {request.staffNote && <small className="cda-note-line"><VhIcon name="edit" />{request.staffNote}</small>}
      {reasons.map((x) => (
        <small key={x.id} className="cda-note-line cda-note-line--parent">
          <VhIcon name="info" />{t('combineDayStaff.parentReason', { reason: t(`combineDayStaff.parentReasons.${PARENT_REASON[x.parentReason as string]}`) })}
        </small>
      ))}
      {removed && <small className="cda-note-line"><VhIcon name="info" />{t('combineDayStaff.athleteRemovedNote')}</small>}
    </>
  );
}

function Contacted({ request, t }: { request: StaffRequest; t: T }) {
  const day = contactedOn(request);
  return (
    <>
      {day
        ? <span className="cda-ok"><VhIcon name="check" />{day}</span>
        : <span className="cda-muted">{t('combineDayStaff.notYet')}</span>}
      <Notes request={request} t={t} />
    </>
  );
}

function Athletes({ request, t }: { request: StaffRequest; t: T }) {
  return (
    <>
      {request.tickets.map((ticket) => (
        <div key={ticket.id} className="cda-ath-row"><AthleteLine athlete={ticket.athlete}><Chip ticket={ticket} t={t} /></AthleteLine></div>
      ))}
    </>
  );
}

const CAPTIONS: Record<StaffFilter, string> = {
  Open: 'open', Upcoming: 'upcoming', AwaitingResults: 'awaiting', Completed: 'completed', Cancelled: 'cancelled', All: 'all',
};

/** Open, Completed, Cancelled and All: one row per request (p10 A, state 1 and 4). */
export function RequestTable({ requests, filter, open }: { requests: StaffRequest[]; filter: StaffFilter; open: OpenAction }) {
  const { t: tt } = useStaticTranslation();
  const t: T = (key, options) => tt(key, options);
  const k = (key: string) => tt(`combineDayStaff.columns.${key}`);
  return (
    <table className="cda-t">
      <caption className="cda-sr">{tt(`combineDayStaff.captions.${CAPTIONS[filter]}`)}</caption>
      <thead>
        <tr>
          <th scope="col">{k('created')}</th>
          <th scope="col">{k('parent')}</th>
          <th scope="col">{k('zip')}</th>
          <th scope="col">{k('days')}</th>
          <th scope="col">{k('athletes')}</th>
          <th scope="col">{k('contacted')}</th>
          <th scope="col"><span className="cda-sr">{k('actions')}</span></th>
        </tr>
      </thead>
      <tbody>
        {requests.map((request) => (
          <tr key={request.id}>
            <td className="cda-num">{createdOn(request)}</td>
            <td><b>{request.parentEmail ?? t('combineDayStaff.noEmail')}</b><TelLink phone={request.phone} /></td>
            <td className="cda-num">{request.zip}</td>
            <td>{request.preferredDays.join(', ')}</td>
            <td className="cda-aths"><Athletes request={request} t={t} /></td>
            <td><Contacted request={request} t={t} /></td>
            <td className="cda-acts-cell"><RequestActions request={request} open={open} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The same rows as cards (below 1100 px, and every phone): the phone number is a tap-to-call link. */
export function RequestCards({ requests, open }: { requests: StaffRequest[]; open: OpenAction }) {
  const { t: tt } = useStaticTranslation();
  const t: T = (key, options) => tt(key, options);
  return (
    <ul className="cda-cards">
      {requests.map((request) => {
        const day = contactedOn(request);
        return (
          <li key={request.id}>
            <article className="cda-card">
              <header><b>{request.parentEmail ?? t('combineDayStaff.noEmail')}</b><span className="cda-num">{createdOn(request)}</span></header>
              <TelLink phone={request.phone} />
              <p>
                {t('combineDayStaff.cardLine', { zip: request.zip, days: request.preferredDays.join(', ') })}
                {day && <> · {t('combineDayStaff.contactedOn', { date: day })}</>}
              </p>
              <div className="cda-aths"><Athletes request={request} t={t} /></div>
              <Notes request={request} t={t} />
              <RequestActions request={request} open={open} compact />
            </article>
          </li>
        );
      })}
    </ul>
  );
}

function RowAthlete({ row, t }: { row: StaffTicketRow; t: T }) {
  return <AthleteLine athlete={row.ticket.athlete}><Chip ticket={row.ticket} t={t} /></AthleteLine>;
}

/** Upcoming (bookings by day) and Awaiting results: one row per ticket (p10 A, states 2 and 3). */
export function TicketTable({ list, open }: { list: StaffList; open: OpenAction }) {
  const { t: tt } = useStaticTranslation();
  const t: T = (key, options) => tt(key, options);
  const k = (key: string) => tt(`combineDayStaff.columns.${key}`);
  const upcoming = list.filter === 'Upcoming';
  const groups = upcoming ? groupByDay(list.rows) : [{ day: '', heading: '', rows: list.rows }];
  return (
    <table className="cda-t cda-t--up">
      <caption className="cda-sr">{tt(`combineDayStaff.captions.${CAPTIONS[list.filter]}`)}</caption>
      <thead>
        <tr>
          <th scope="col">{upcoming ? k('start') : k('was')}</th>
          <th scope="col">{k('place')}</th>
          <th scope="col">{k('athlete')}</th>
          <th scope="col">{k('parent')}</th>
          <th scope="col"><span className="cda-sr">{k('actions')}</span></th>
        </tr>
      </thead>
      {groups.map((group) => (
        <tbody key={group.day || 'rows'}>
          {upcoming && (
            <tr className="cda-dayh"><th colSpan={5} scope="colgroup">{group.heading}</th></tr>
          )}
          {group.rows.map((row) => (
            <tr key={row.ticket.id}>
              <td className="cda-num cda-tm">{upcoming ? row.ticket.startTime : <>{visitLine(row.ticket)}</>}</td>
              <td>{row.ticket.placeName}</td>
              <td className="cda-aths"><RowAthlete row={row} t={t} /></td>
              <td><b>{row.request.parentEmail ?? t('combineDayStaff.noEmail')}</b><TelLink phone={row.request.phone} /></td>
              <td className="cda-acts-cell"><TicketActions request={row.request} ticket={row.ticket} open={open} /></td>
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  );
}

/** Upcoming and Awaiting results as cards: day headings, then a time, the athlete, the place and the buttons. */
export function TicketCards({ list, open }: { list: StaffList; open: OpenAction }) {
  const { t: tt } = useStaticTranslation();
  const t: T = (key, options) => tt(key, options);
  const upcoming = list.filter === 'Upcoming';
  const groups = upcoming ? groupByDay(list.rows) : [{ day: '', heading: '', rows: list.rows }];
  return (
    <div className="cda-days">
      {groups.map((group) => (
        <section key={group.day || 'rows'} aria-label={group.heading || undefined}>
          {upcoming && <h3 className="cda-dayh-m">{group.heading}</h3>}
          <ul className="cda-ups">
            {group.rows.map((row) => (
              <li key={row.ticket.id} className="cda-up">
                <b className="cda-num cda-up__t">{upcoming ? row.ticket.startTime : visitLine(row.ticket)}</b>
                <span className="cda-up__who">
                  <RowAthlete row={row} t={t} />
                  <small>{row.ticket.placeName}</small>
                  <small><b>{row.request.parentEmail ?? t('combineDayStaff.noEmail')}</b></small>
                  <TelLink phone={row.request.phone} />
                </span>
                <TicketActions request={row.request} ticket={row.ticket} open={open} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
