// Combine Day requests as the app uses them (G5-C8): the parent's requests with one ticket per athlete. Mapped from the
// API's DTOs in CombineDayService, so pages never see nullable strings or the server's spelling of times.

/** The seven days a parent can name, as the server spells them. */
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export type Day = (typeof DAYS)[number];

export type TicketStatus = 'Requested' | 'RescheduleRequested' | 'Confirmed' | 'Completed' | 'Cancelled';

/** The three facility measures a coach enters, in the order the page shows them. */
export const COMBINE_DAY_MEASURES = ['shuttle_run', 'throw', 'kick'] as const;

export type CancelReasonKind = 'ParentCancelled' | 'NotInArea' | 'CouldNotReach' | 'AthleteDeleted' | 'AccountClosed' | 'Other';
export type ParentReason = 'DateDoesntWork' | 'NoLongerNeeded' | 'Other';

export interface TicketResultValue {
  measure: string;
  /** The number as the server sent it ("11.8"); null for "Didn't test". */
  value: string | null;
  didntTest: boolean;
  measuredOn: string | null;
}

export interface TicketResults {
  measuredOn: string | null;
  entered: number;
  needed: number;
  values: TicketResultValue[];
}

export interface CombineDayTicket {
  id: string;
  /** Null once the athlete is deleted. */
  athleteId: string | null;
  status: TicketStatus;
  /** YYYY-MM-DD of the visit. */
  scheduledOn: string | null;
  /** "10:30": local to the place. */
  startTime: string | null;
  timeZoneId: string | null;
  /** The start as an instant (ISO, UTC): the page never converts time zones. */
  startsAtUtc: string | null;
  placeName: string | null;
  placeAddress: string | null;
  resultsEnteredAt: string | null;
  results: TicketResults | null;
  cancelledAt: string | null;
  cancelReason: CancelReasonKind | null;
  parentReason: ParentReason | null;
}

export interface CombineDayRequest {
  id: string;
  createdAt: string;
  /** YYYY-MM-DD */
  requestedOn: string;
  zip: string;
  preferredDays: Day[];
  phone: string;
  /** Staff have been in touch. */
  contacted: boolean;
  tickets: CombineDayTicket[];
}

export interface CreateRequestInput {
  athleteIds: string[];
  zip: string;
  preferredDays: Day[];
  phone: string;
}
