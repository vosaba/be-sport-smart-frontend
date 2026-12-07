// The staff side of Combine Day (G5-C6 list, contacted, confirm or move, cancel; G5-C7 results): POST commands under
// api/v1/combineDay/, Admin only. Every call rejects with a SaveError (src/api/errors.ts); the server's code and
// errorData ride along. Wire types come from the generated schema.
import type {
  ConfirmInput, FacilityNotation, SaveResultsInput, StaffAthlete, StaffCancelReason, StaffCounts, StaffFilter, StaffList,
  StaffRequest, StaffResults, StaffTicket, TicketStatus,
} from '../domain/combineDayStaff';

import { command } from './client';
import { toSaveError } from './errors';
import type {
  StaffCancelCombineDayTicketsRequest, StaffCombineDayRequestDto, StaffCombineDayTicketDto, StaffConfirmCombineDayTicketsRequest,
  StaffGetCombineDayRequestsRequest, StaffGetCombineDayRequestsResponse, StaffMarkCombineDayContactedRequest,
  StaffSaveCombineDayResultsRequest,
} from './types';

export const combineDayStaffCommands = {
  list: 'combineDay/staffGetCombineDayRequests',
  markContacted: 'combineDay/staffMarkCombineDayContacted',
  confirm: 'combineDay/staffConfirmCombineDayTickets',
  cancel: 'combineDay/staffCancelCombineDayTickets',
  saveResults: 'combineDay/staffSaveCombineDayResults',
} as const;

async function call<T>(path: string, body: object): Promise<T> {
  try {
    return await command<T>(path, body);
  } catch (error) {
    throw toSaveError(error);
  }
}

const EMPTY_COUNTS: StaffCounts = { open: 0, upcoming: 0, awaitingResults: 0, completed: 0, cancelled: 0, all: 0 };
const asGender = (g: string | null | undefined) => (g === 'Male' ? 'Male' : 'Female');
const asNotation = (n: string | null | undefined): FacilityNotation | null => (n === 'DidntTest' ? 'DidntTest' : null);
const asStatus = (s: string | null | undefined): TicketStatus => (
  s === 'RescheduleRequested' || s === 'Confirmed' || s === 'Completed' || s === 'Cancelled' ? s : 'Requested');

function toAthlete(a: StaffCombineDayTicketDto['athlete']): StaffAthlete | null {
  return a ? { id: a.id, name: a.name ?? '', age: a.age, gender: asGender(a.gender), colour: a.colour ?? 'blue' } : null;
}

function toResults(r: StaffCombineDayTicketDto['results'], fallbackNeeded = 3): StaffResults {
  return {
    measuredOn: r?.measuredOn ?? null,
    entered: r?.entered ?? 0,
    needed: r?.needed ?? fallbackNeeded,
    values: (r?.values ?? []).filter((v) => !!v.measure).map((v) => ({
      measure: v.measure as string, value: v.value ?? null, notation: asNotation(v.notation), measuredOn: v.measuredOn,
    })),
  };
}

export function toStaffTicket(t: StaffCombineDayTicketDto): StaffTicket {
  return {
    id: t.id,
    athlete: toAthlete(t.athlete),
    status: asStatus(t.status),
    scheduledOn: t.scheduledOn ?? null,
    startTime: t.startTime ?? null,
    timeZoneId: t.timeZoneId ?? null,
    startsAtUtc: t.startsAtUtc ?? null,
    hasStarted: t.hasStarted,
    placeName: t.placeName ?? null,
    placeAddress: t.placeAddress ?? null,
    resultsEnteredAt: t.resultsEnteredAt ?? null,
    results: toResults(t.results),
    cancelReason: t.cancelReason ?? null,
    parentReason: t.parentReason ?? null,
  };
}

export function toStaffRequest(r: StaffCombineDayRequestDto): StaffRequest {
  return {
    id: r.id,
    createdAt: r.createdAt,
    requestedOn: r.requestedOn,
    status: r.status ?? '',
    parentEmail: r.parentEmail ?? null,
    phone: r.phone ?? '',
    zip: r.zip ?? '',
    preferredDays: r.preferredDays ?? [],
    contactedAt: r.contactedAt ?? null,
    staffNote: r.staffNote ?? null,
    tickets: (r.tickets ?? []).map(toStaffTicket),
  };
}

const asFilter = (f: string | null | undefined, fallback: StaffFilter): StaffFilter => (
  f === 'Open' || f === 'Upcoming' || f === 'AwaitingResults' || f === 'Completed' || f === 'Cancelled' || f === 'All' ? f : fallback);

export function toStaffList(r: StaffGetCombineDayRequestsResponse, asked: StaffFilter): StaffList {
  const requests = (r.requests ?? []).map(toStaffRequest);
  const byTicket = new Map<string, { request: StaffRequest; ticket: StaffTicket }>();
  for (const request of requests) for (const ticket of request.tickets) byTicket.set(ticket.id, { request, ticket });
  return {
    filter: asFilter(r.filter, asked),
    skip: r.skip,
    take: r.take,
    total: r.total,
    counts: { ...EMPTY_COUNTS, ...(r.counts ?? {}) },
    defaultTimeZoneId: r.defaultTimeZoneId ?? 'America/New_York',
    requests,
    rows: (r.ticketRows ?? []).flatMap((row) => {
      const found = row.ticketId ? byTicket.get(row.ticketId) : undefined;
      return found ? [found] : [];
    }),
  };
}

export const combineDayStaffApi = {
  async list(filter: StaffFilter, skip = 0, take = 50): Promise<StaffList> {
    const body: StaffGetCombineDayRequestsRequest = { filter, skip, take };
    return toStaffList(await call<StaffGetCombineDayRequestsResponse>(combineDayStaffCommands.list, body), filter);
  },

  async markContacted(requestId: string, note: string | null): Promise<StaffRequest> {
    const body: StaffMarkCombineDayContactedRequest = { requestId, note };
    return toStaffRequest(await call<StaffCombineDayRequestDto>(combineDayStaffCommands.markContacted, body));
  },

  /** Confirms the open tickets that have no date yet, or moves the ones that have: the server tells them apart. */
  async confirm(input: ConfirmInput): Promise<StaffRequest> {
    const body: StaffConfirmCombineDayTicketsRequest = { ...input };
    return toStaffRequest(await call<StaffCombineDayRequestDto>(combineDayStaffCommands.confirm, body));
  },

  async cancel(requestId: string, ticketIds: string[], reason: StaffCancelReason): Promise<StaffRequest> {
    const body: StaffCancelCombineDayTicketsRequest = { requestId, ticketIds, reason };
    return toStaffRequest(await call<StaffCombineDayRequestDto>(combineDayStaffCommands.cancel, body));
  },

  async saveResults(input: SaveResultsInput): Promise<StaffRequest> {
    const body: StaffSaveCombineDayResultsRequest = { ...input };
    return toStaffRequest(await call<StaffCombineDayRequestDto>(combineDayStaffCommands.saveResults, body));
  },
};
