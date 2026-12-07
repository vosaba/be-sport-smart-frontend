import Button from '@mui/material/Button';

import { VhIcon } from '../../../components/vh';
import type { StaffRequest, StaffTicket } from '../../../domain/combineDayStaff';
import { useStaticTranslation } from '../../../hooks/UseTranslation';

import { bookableTickets, movableTickets, openTickets, takesResults } from './staffFormat';

/** What a button on the page opens. A ticket row names its ticket; a request row acts on the request's tickets. */
export type StaffAction =
  | { kind: 'contacted'; request: StaffRequest }
  | { kind: 'book' | 'move' | 'cancel'; request: StaffRequest; ticketId?: string }
  | { kind: 'results'; request: StaffRequest; ticket: StaffTicket };

export type OpenAction = (action: StaffAction) => void;

/** Who the buttons are about, for their accessible names ("Book: Mia and Leo"). */
function who(request: StaffRequest, only?: StaffTicket): string {
  const tickets = only ? [only] : request.tickets;
  return tickets.map((t) => t.athlete?.name).filter(Boolean).join(', ');
}

/** The buttons of one request row or card: Mark contacted, Book, Move, Cancel and Enter/Edit results (per ticket). */
export function RequestActions({ request, open, compact = false }: { request: StaffRequest; open: OpenAction; compact?: boolean }) {
  const { t } = useStaticTranslation();
  const k = (key: string) => t(`combineDayStaff.actions.${key}`);
  const names = who(request);
  const label = (action: string) => (names ? `${action}: ${names}` : action);
  const resultsTickets = request.tickets.filter(takesResults);
  const size = 'small' as const;
  const showContact = request.tickets.some((x) => x.status === 'Requested');
  return (
    <div className="cda-acts">
      {showContact && (
        <Button size={size} startIcon={<VhIcon name="check" />} onClick={() => open({ kind: 'contacted', request })} aria-label={label(k('markContacted'))}>
          {compact ? k('contactedShort') : k('markContacted')}
        </Button>
      )}
      {bookableTickets(request).length > 0 && (
        <Button size={size} variant="contained" color="primary" startIcon={<VhIcon name="ticket" />} onClick={() => open({ kind: 'book', request })}
          aria-label={label(k('book'))}>{k('book')}</Button>
      )}
      {movableTickets(request).length > 0 && (
        <Button size={size} variant="contained" color="primary" startIcon={<VhIcon name="reschedule" />} onClick={() => open({ kind: 'move', request })}
          aria-label={label(k('move'))}>{k('move')}</Button>
      )}
      {resultsTickets.map((ticket) => (
        <ResultsButton key={ticket.id} request={request} ticket={ticket} open={open} named={resultsTickets.length > 1} />
      ))}
      {openTickets(request).length > 0 && (
        <Button size={size} variant="text" onClick={() => open({ kind: 'cancel', request })} aria-label={label(k('cancel'))}>{k('cancel')}</Button>
      )}
    </div>
  );
}

export function ResultsButton({ request, ticket, open, named = false }: { request: StaffRequest; ticket: StaffTicket; open: OpenAction; named?: boolean }) {
  const { t } = useStaticTranslation();
  const edit = ticket.status === 'Completed';
  const text = t(`combineDayStaff.actions.${edit ? 'editResults' : 'enterResults'}`);
  const name = ticket.athlete?.name ?? '';
  return (
    <Button size="small" variant={edit ? 'outlined' : 'contained'} color={edit ? 'inherit' : 'gold'} startIcon={<VhIcon name={edit ? 'edit' : 'stopwatch'} />}
      onClick={() => open({ kind: 'results', request, ticket })} aria-label={name ? `${text}: ${name}` : text}>
      {named && name ? `${text}: ${name}` : text}
    </Button>
  );
}

/** The buttons of one ticket row (Upcoming, Awaiting results): Move, Cancel, or Enter results. */
export function TicketActions({ request, ticket, open }: { request: StaffRequest; ticket: StaffTicket; open: OpenAction }) {
  const { t } = useStaticTranslation();
  const k = (key: string) => t(`combineDayStaff.actions.${key}`);
  const name = ticket.athlete?.name;
  const label = (action: string) => (name ? `${action}: ${name}` : action);
  const isOpen = ticket.status === 'Requested' || ticket.status === 'RescheduleRequested' || ticket.status === 'Confirmed';
  return (
    <div className="cda-acts">
      {takesResults(ticket) && <ResultsButton request={request} ticket={ticket} open={open} />}
      {isOpen && ticket.scheduledOn !== null && (
        <Button size="small" startIcon={<VhIcon name="reschedule" />} onClick={() => open({ kind: 'move', request, ticketId: ticket.id })} aria-label={label(k('move'))}>
          {k('move')}
        </Button>
      )}
      {isOpen && (
        <Button size="small" variant="text" onClick={() => open({ kind: 'cancel', request, ticketId: ticket.id })} aria-label={label(k('cancel'))}>{k('cancel')}</Button>
      )}
    </div>
  );
}
