// Who a Reschedule or Cancel can cover (G5-C8): the athletes whose open tickets share the same visit (the same date,
// time and place), or, before any date is set, the athletes in the same request who are still waiting.
import type { CombineDayRequest, CombineDayTicket } from './types';

const isOpen = (t: CombineDayTicket) => t.status === 'Requested' || t.status === 'RescheduleRequested' || t.status === 'Confirmed';

const sameVisit = (a: CombineDayTicket, b: CombineDayTicket) =>
  a.scheduledOn === b.scheduledOn && a.startTime === b.startTime && a.placeName === b.placeName;

/** The open tickets of the request that share this ticket's visit, this one first. Tickets of deleted athletes are left out. */
export function ticketGroup(request: CombineDayRequest, ticket: CombineDayTicket): CombineDayTicket[] {
  const others = request.tickets.filter((t) => t.id !== ticket.id && t.athleteId !== null && isOpen(t) && sameVisit(t, ticket));
  return [ticket, ...others];
}
