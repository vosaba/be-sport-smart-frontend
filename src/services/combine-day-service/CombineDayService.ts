// The parent's Combine Day commands (G5-C5, results from G5-C7). Every call rejects with a SaveError (src/api/errors.ts),
// so pages read the kind, the code (CombineDayAlreadyRequested, CombineDayTooLate …) and `data` (errorData).
import { command } from '../../api/client';
import { toSaveError } from '../../api/errors';
import type {
  AskCombineDayRescheduleRequest, CancelCombineDayTicketsRequest, CombineDayRequestDto, CombineDayTicketDto,
  CreateCombineDayRequestRequest, GetCombineDayRequestsResponse,
} from '../../api/types';
import {
  type CancelReasonKind, type CombineDayRequest, type CombineDayTicket, type CreateRequestInput, DAYS, type Day, type ParentReason,
  type TicketResults, type TicketStatus,
} from '../../features/combine-day/types';

const STATUSES: readonly TicketStatus[] = ['Requested', 'RescheduleRequested', 'Confirmed', 'Completed', 'Cancelled'];
const CANCEL_REASONS: readonly CancelReasonKind[] = ['ParentCancelled', 'NotInArea', 'CouldNotReach', 'AthleteDeleted', 'AccountClosed', 'Other'];
const PARENT_REASONS: readonly ParentReason[] = ['DateDoesntWork', 'NoLongerNeeded', 'Other'];

const oneOf = <T extends string>(list: readonly T[], value: string | null | undefined): T | null =>
  list.includes(value as T) ? (value as T) : null;

/** "10:30:00" → "10:30". */
const clock = (time: string | null | undefined): string | null => {
  const m = time ? /^(\d{1,2}):(\d{2})/.exec(time) : null;
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
};

function toResults(dto: CombineDayTicketDto['results']): TicketResults | null {
  if (!dto) return null;
  return {
    measuredOn: dto.measuredOn ?? null,
    entered: dto.entered,
    needed: dto.needed,
    values: (dto.values ?? []).map((v) => ({
      measure: v.measure ?? '',
      value: v.value ?? null,
      didntTest: v.notation === 'DidntTest',
      measuredOn: v.measuredOn ?? null,
    })),
  };
}

export function toTicket(dto: CombineDayTicketDto): CombineDayTicket {
  return {
    id: dto.id,
    athleteId: dto.athleteId ?? null,
    status: oneOf(STATUSES, dto.status) ?? 'Requested',
    scheduledOn: dto.scheduledOn ?? null,
    startTime: clock(dto.startTime),
    timeZoneId: dto.timeZoneId ?? null,
    startsAtUtc: dto.startsAtUtc ?? null,
    placeName: dto.placeName?.trim() || null,
    placeAddress: dto.placeAddress?.trim() || null,
    resultsEnteredAt: dto.resultsEnteredAt ?? null,
    results: toResults(dto.results),
    cancelledAt: dto.cancelledAt ?? null,
    cancelReason: oneOf(CANCEL_REASONS, dto.cancelReason),
    parentReason: oneOf(PARENT_REASONS, dto.parentReason),
  };
}

export function toRequest(dto: CombineDayRequestDto): CombineDayRequest {
  return {
    id: dto.id,
    createdAt: dto.createdAt,
    requestedOn: dto.requestedOn,
    zip: dto.zip ?? '',
    preferredDays: (dto.preferredDays ?? []).filter((d): d is Day => (DAYS as readonly string[]).includes(d)),
    phone: dto.phone ?? '',
    contacted: dto.contacted,
    tickets: (dto.tickets ?? []).map(toTicket),
  };
}

async function call<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    throw toSaveError(error);
  }
}

export const combineDayService = {
  /** The parent's requests of the last 12 months, newest first. */
  getRequests: (): Promise<CombineDayRequest[]> =>
    call(async () => ((await command<GetCombineDayRequestsResponse>('combineDay/getCombineDayRequests', {})).requests ?? []).map(toRequest)),

  create: (input: CreateRequestInput): Promise<CombineDayRequest> =>
    call(async () => toRequest(await command<CombineDayRequestDto>('combineDay/createCombineDayRequest', {
      athleteIds: input.athleteIds, zip: input.zip, preferredDays: input.preferredDays, phone: input.phone,
    } satisfies CreateCombineDayRequestRequest))),

  /** Empty `ticketIds`: every open ticket. `preferredDays` replaces the request's days when given. */
  askReschedule: (requestId: string, ticketIds: string[], preferredDays?: Day[]): Promise<CombineDayRequest> =>
    call(async () => toRequest(await command<CombineDayRequestDto>('combineDay/askCombineDayReschedule', {
      requestId, ticketIds, ...(preferredDays && preferredDays.length > 0 ? { preferredDays } : {}),
    } satisfies AskCombineDayRescheduleRequest))),

  cancel: (requestId: string, ticketIds: string[], reason?: ParentReason): Promise<CombineDayRequest> =>
    call(async () => toRequest(await command<CombineDayRequestDto>('combineDay/cancelCombineDayTickets', {
      requestId, ticketIds, ...(reason ? { reason } : {}),
    } satisfies CancelCombineDayTicketsRequest))),
};
