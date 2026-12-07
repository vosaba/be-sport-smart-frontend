// Pure helpers of the staff page (G5-C9): which actions a ticket gets, how it is named, how bookings group by day.
// Nothing here reads the clock or the page; copy comes from the static namespace through a `t` the caller passes.
import type { StaffRequest, StaffTicket, StaffTicketRow } from '../../../domain/combineDayStaff';
import { shortDate, weekdayShortDate } from '../../../domain/dates';
import type { Translate } from '../../../domain/translate';

/** Requested, asked to move, or Confirmed: staff can still book, move or cancel it (backend `IsOpen`). */
export const isOpenTicket = (t: StaffTicket): boolean => t.status === 'Requested' || t.status === 'RescheduleRequested' || t.status === 'Confirmed';

/** A ticket that never got a date: "Book" confirms it for the first time. */
export const isUndated = (t: StaffTicket): boolean => t.scheduledOn === null;

/** Results can be entered for a Confirmed or Completed ticket whose athlete still exists (backend `TakesResults`). */
export const takesResults = (t: StaffTicket): boolean => (t.status === 'Confirmed' || t.status === 'Completed') && t.athlete !== null;

export const openTickets = (r: StaffRequest): StaffTicket[] => r.tickets.filter(isOpenTicket);
export const bookableTickets = (r: StaffRequest): StaffTicket[] => openTickets(r).filter(isUndated);
export const movableTickets = (r: StaffRequest): StaffTicket[] => openTickets(r).filter((t) => !isUndated(t));

/** "Sat 28 Nov, 10:30" (the start time may be missing). */
export function visitLine(t: Pick<StaffTicket, 'scheduledOn' | 'startTime'>): string {
  if (!t.scheduledOn) return '';
  return t.startTime ? `${weekdayShortDate(t.scheduledOn)}, ${t.startTime}` : weekdayShortDate(t.scheduledOn);
}

/** "Mia · 11 · girl" parts: age and "girl" or "boy". */
export const genderWord = (gender: 'Male' | 'Female', t: Translate): string => t(gender === 'Male' ? 'combineDayStaff.boy' : 'combineDayStaff.girl');

export type ChipKind = 'requested' | 'move' | 'booked' | 'pending' | 'done' | 'cancelled';

export interface TicketChip {
  kind: ChipKind;
  text: string;
}

const CANCEL_WORDS: Record<string, string> = {
  ParentCancelled: 'parent', NotInArea: 'notInArea', CouldNotReach: 'couldNotReach', AthleteDeleted: 'athleteDeleted',
  AccountClosed: 'accountClosed', Other: 'other',
};

/** The status chip of a ticket: "Requested", "Asked to move · was Sat 13 Mar", "Booked", "1 of 3 results", "Completed · 21 Nov", "Cancelled · parent". */
export function ticketChip(ticket: StaffTicket, t: Translate): TicketChip {
  const k = (key: string, options?: Record<string, unknown>) => t(`combineDayStaff.chip.${key}`, options);
  switch (ticket.status) {
    case 'Requested':
      return { kind: 'requested', text: k('requested') };
    case 'RescheduleRequested':
      return { kind: 'move', text: ticket.scheduledOn ? k('moveWas', { date: weekdayShortDate(ticket.scheduledOn) }) : k('move') };
    case 'Confirmed': {
      const { entered, needed } = ticket.results;
      if (entered > 0) return { kind: 'pending', text: k('results', { entered, needed }) };
      return ticket.hasStarted ? { kind: 'pending', text: k('awaiting') } : { kind: 'booked', text: k('booked') };
    }
    case 'Completed':
      return { kind: 'done', text: ticket.resultsEnteredAt ? k('completedOn', { date: shortDate(ticket.resultsEnteredAt.slice(0, 10)) }) : k('completed') };
    case 'Cancelled': {
      const word = CANCEL_WORDS[ticket.cancelReason ?? ''];
      return { kind: 'cancelled', text: word ? k('cancelledBy', { who: k(`cancelWho.${word}`) }) : k('cancelled') };
    }
  }
}

/** "26 Nov" from the request's creation day. */
export const createdOn = (request: Pick<StaffRequest, 'requestedOn'>): string => shortDate(request.requestedOn);

export const contactedOn = (request: Pick<StaffRequest, 'contactedAt'>): string | null => (request.contactedAt ? shortDate(request.contactedAt.slice(0, 10)) : null);

export interface DayGroup {
  /** YYYY-MM-DD, or '' for rows without a date. */
  day: string;
  heading: string;
  rows: StaffTicketRow[];
}

/** Upcoming: the server's rows are already in date and time order; this puts the day headings between them. */
export function groupByDay(rows: StaffTicketRow[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const row of rows) {
    const day = row.ticket.scheduledOn ?? '';
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.rows.push(row);
    else groups.push({ day, heading: day ? weekdayShortDate(day) : '', rows: [row] });
  }
  return groups;
}

/** The phone number as a `tel:` address: '+' and digits only. */
export const telHref = (phone: string): string => `tel:${phone.replace(/[^\d+]/g, '')}`;


