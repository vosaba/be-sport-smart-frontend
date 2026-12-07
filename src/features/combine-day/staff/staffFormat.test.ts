import { describe, expect, it } from 'vitest';

import { toStaffRequest, toStaffTicket } from '../../../api/combineDayStaff';
import type { StaffTicket, StaffTicketRow } from '../../../domain/combineDayStaff';
import i18nForTests from '../../../test/i18nForTests';
import { booked, ELSA, HANA, LEO, MIA, request, ticket } from '../../../test/staffCombineDayFixtures';

import { bookableTickets, groupByDay, isOpenTicket, movableTickets, takesResults, telHref, ticketChip, visitLine } from './staffFormat';

const t = (key: string, options?: Record<string, unknown>) => i18nForTests.t(key, options) as string;
const tk = (dto: Parameters<typeof toStaffTicket>[0]): StaffTicket => toStaffTicket(dto);

describe('which tickets can be acted on', () => {
  it('open is Requested, asked to move or Confirmed; results need a Confirmed or Completed ticket with an athlete', () => {
    expect(isOpenTicket(tk(ticket('a', MIA)))).toBe(true);
    expect(isOpenTicket(tk(ticket('a', MIA, { status: 'RescheduleRequested', scheduledOn: '2027-03-13' })))).toBe(true);
    expect(isOpenTicket(tk(booked('a', MIA)))).toBe(true);
    expect(isOpenTicket(tk(ticket('a', MIA, { status: 'Completed' })))).toBe(false);
    expect(isOpenTicket(tk(ticket('a', MIA, { status: 'Cancelled' })))).toBe(false);
    expect(takesResults(tk(booked('a', MIA)))).toBe(true);
    expect(takesResults(tk(ticket('a', MIA, { status: 'Completed' })))).toBe(true);
    expect(takesResults(tk(ticket('a', MIA)))).toBe(false);
    expect(takesResults(tk(booked('a', null)))).toBe(false);
  });

  it('Book takes the tickets without a date, Move the ones that have one', () => {
    const r = toStaffRequest(request('r', [ticket('t1', MIA), booked('t2', LEO), ticket('t3', ELSA, { status: 'RescheduleRequested', scheduledOn: '2027-03-13' })]));
    expect(bookableTickets(r).map((x) => x.id)).toEqual(['t1']);
    expect(movableTickets(r).map((x) => x.id)).toEqual(['t2', 't3']);
  });
});

describe('the status chip', () => {
  it.each([
    [ticket('a', HANA), 'requested', 'Requested'],
    [ticket('a', ELSA, { status: 'RescheduleRequested', scheduledOn: '2027-03-13' }), 'move', 'Asked to move · was Sat 13 Mar'],
    [booked('a', MIA), 'booked', 'Booked'],
    [booked('a', MIA, { hasStarted: true }), 'pending', 'Awaiting results'],
    [booked('a', MIA, { hasStarted: true, results: { measuredOn: '2027-03-13', entered: 1, needed: 3, values: [] } }), 'pending', '1 of 3 results'],
    [ticket('a', MIA, { status: 'Completed', resultsEnteredAt: '2026-11-21T15:00:00Z' }), 'done', 'Completed · 21 Nov'],
    [ticket('a', MIA, { status: 'Cancelled', cancelReason: 'ParentCancelled' }), 'cancelled', 'Cancelled · parent'],
    [ticket('a', null, { status: 'Cancelled', cancelReason: 'AthleteDeleted' }), 'cancelled', 'Cancelled · athlete deleted'],
  ])('%#', (dto, kind, text) => {
    expect(ticketChip(tk(dto), t)).toEqual({ kind, text });
  });
});

describe('Upcoming: bookings by day', () => {
  const row = (id: string, day: string, time: string, place = 'Northside Sports Lab'): StaffTicketRow => {
    const r = toStaffRequest(request(`r-${id}`, [booked(id, MIA, { scheduledOn: day, startTime: time, placeName: place })]));
    return { request: r, ticket: r.tickets[0] };
  };

  it('puts a heading between days and keeps the server order inside a day', () => {
    const groups = groupByDay([row('a', '2027-03-13', '10:30'), row('b', '2027-03-13', '11:15'), row('c', '2027-03-14', '09:30', 'Lakemont Fieldhouse')]);
    expect(groups.map((g) => g.heading)).toEqual(['Sat 13 Mar', 'Sun 14 Mar']);
    expect(groups.map((g) => g.rows.map((r) => r.ticket.id))).toEqual([['a', 'b'], ['c']]);
  });

  it('a visit reads "Sat 13 Mar, 10:30"', () => {
    expect(visitLine({ scheduledOn: '2027-03-13', startTime: '10:30' })).toBe('Sat 13 Mar, 10:30');
    expect(visitLine({ scheduledOn: null, startTime: null })).toBe('');
  });
});

describe('phone numbers', () => {
  it('make a tel: link of the plus sign and digits only', () => {
    expect(telHref('+1 (555) 0100')).toBe('tel:+15550100');
  });
});
