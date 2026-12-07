// Made-up staff Combine Day answers (the design's Parker, Ito and Okafor families), in the wire shape of
// StaffGetCombineDayRequests (G5-C6) and StaffSaveCombineDayResults (G5-C7). Never the dev seed, never real data.
import type { StaffCombineDayCounts, StaffCombineDayRequestDto, StaffCombineDayTicketDto, StaffGetCombineDayRequestsResponse } from '../api/types';

export const staffAthlete = (name: string, age: number, gender: 'Male' | 'Female', colour: string, id = `${name.toLowerCase()}-id`) =>
  ({ id, name, age, gender, colour });

export const MIA = staffAthlete('Mia', 11, 'Female', 'red');
export const LEO = staffAthlete('Leo', 14, 'Male', 'blue');
export const HANA = staffAthlete('Hana', 9, 'Female', 'red', 'hana-id');
export const ELSA = staffAthlete('Elsa', 13, 'Female', 'orange', 'elsa-id');
export const JONAH = staffAthlete('Jonah', 15, 'Male', 'green', 'jonah-id');

const NO_RESULTS = { measuredOn: null, entered: 0, needed: 3, values: [] };

export function ticket(id: string, athlete: StaffCombineDayTicketDto['athlete'], over: Partial<StaffCombineDayTicketDto> = {}): StaffCombineDayTicketDto {
  return {
    id, athlete, status: 'Requested', scheduledOn: null, startTime: null, timeZoneId: null, startsAtUtc: null, hasStarted: false, placeName: null, placeAddress: null,
    confirmedAt: null, movedAt: null, reminderSentAt: null, resultsEnteredAt: null, results: NO_RESULTS, cancelledAt: null, cancelReason: null, parentReason: null,
    createdAt: '2026-12-05T09:00:00Z', ...over,
  };
}

export const booked = (id: string, athlete: StaffCombineDayTicketDto['athlete'], over: Partial<StaffCombineDayTicketDto> = {}) =>
  ticket(id, athlete, {
    status: 'Confirmed', scheduledOn: '2027-03-13', startTime: '10:30', timeZoneId: 'America/New_York', startsAtUtc: '2027-03-13T14:30:00Z',
    placeName: 'Northside Sports Lab', placeAddress: '12 Fieldhouse Lane, Lakemont', ...over,
  });

export function request(id: string, tickets: StaffCombineDayTicketDto[], over: Partial<StaffCombineDayRequestDto> = {}): StaffCombineDayRequestDto {
  return {
    id, createdAt: '2026-12-05T09:00:00Z', requestedOn: '2026-12-05', updatedAt: '2026-12-05T09:00:00Z', status: 'Requested', parentUserId: 'parent-a',
    parentEmail: 'dana@parker.test', phone: '+15550100', zip: '12345', preferredDays: ['Sat', 'Sun'], contactedAt: null, staffNote: null, tickets, ...over,
  };
}

export const COUNTS: StaffCombineDayCounts = { open: 2, upcoming: 3, awaitingResults: 1, completed: 4, cancelled: 1, all: 8 };

export function list(
  filter: string, requests: StaffCombineDayRequestDto[], over: Partial<StaffGetCombineDayRequestsResponse> = {},
): StaffGetCombineDayRequestsResponse {
  const rows = filter === 'Upcoming' || filter === 'AwaitingResults'
    ? requests.flatMap((r) => (r.tickets ?? []).map((t) => ({ requestId: r.id, ticketId: t.id })))
    : [];
  return { filter, skip: 0, take: 50, total: rows.length || requests.length, counts: COUNTS, defaultTimeZoneId: 'America/New_York', requests, ticketRows: rows, ...over };
}

/** The three facility measures as GetAvailableMeasures sends them, with the design's limits (6 to 30 sec, 3 to 45 m/s). */
export const FACILITY_MEASURES = [
  { name: 'shuttle_run', type: 'Number', minValue: 6, maxValue: 30, availability: 'Facility', measurableByUser: false, options: [], atFacility: true, points: 7 },
  { name: 'throw', type: 'Number', minValue: 3, maxValue: 45, availability: 'Facility', measurableByUser: false, options: [], atFacility: true, points: 7 },
  { name: 'kick', type: 'Number', minValue: 3, maxValue: 45, availability: 'Facility', measurableByUser: false, options: [], atFacility: true, points: 7 },
  { name: 'height', type: 'Number', minValue: 80, maxValue: 230, availability: 'NoRestriction', measurableByUser: true, options: [], atFacility: false, points: 11 },
];
