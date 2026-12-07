// Combine Day as staff see it (G5-C9): the app's own shapes for the staff list, adapted from the generated DTOs in
// src/api/combineDayStaff.ts. Dates are YYYY-MM-DD, times HH:mm, both local to the place (backend Staff DTOs).
import type { Gender } from './athlete';

export const STAFF_FILTERS = ['Open', 'Upcoming', 'AwaitingResults', 'Completed', 'Cancelled', 'All'] as const;
export type StaffFilter = (typeof STAFF_FILTERS)[number];

export type TicketStatus = 'Requested' | 'RescheduleRequested' | 'Confirmed' | 'Completed' | 'Cancelled';
export type StaffCancelReason = 'NotInArea' | 'CouldNotReach' | 'Other';
export type FacilityNotation = 'DidntTest';

export interface StaffAthlete {
  id: string;
  name: string;
  age: number;
  gender: Gender;
  colour: string;
}

export interface StaffResultValue {
  measure: string;
  value: string | null;
  notation: FacilityNotation | null;
  measuredOn: string;
}

export interface StaffResults {
  /** The day the coach measured; null until the first save. */
  measuredOn: string | null;
  entered: number;
  needed: number;
  values: StaffResultValue[];
}

export interface StaffTicket {
  id: string;
  /** Null once the athlete was deleted ("Athlete removed"). */
  athlete: StaffAthlete | null;
  status: TicketStatus;
  scheduledOn: string | null;
  startTime: string | null;
  timeZoneId: string | null;
  startsAtUtc: string | null;
  hasStarted: boolean;
  placeName: string | null;
  placeAddress: string | null;
  resultsEnteredAt: string | null;
  results: StaffResults;
  cancelReason: string | null;
  parentReason: string | null;
}

export interface StaffRequest {
  id: string;
  createdAt: string;
  requestedOn: string;
  status: string;
  parentEmail: string | null;
  phone: string;
  zip: string;
  preferredDays: string[];
  contactedAt: string | null;
  staffNote: string | null;
  tickets: StaffTicket[];
}

/** One row of the ticket views (Upcoming, Awaiting results): a ticket and the request it belongs to. */
export interface StaffTicketRow {
  request: StaffRequest;
  ticket: StaffTicket;
}

export type StaffCounts = Record<'open' | 'upcoming' | 'awaitingResults' | 'completed' | 'cancelled' | 'all', number>;

export interface StaffList {
  filter: StaffFilter;
  skip: number;
  take: number;
  total: number;
  counts: StaffCounts;
  defaultTimeZoneId: string;
  requests: StaffRequest[];
  /** Upcoming and Awaiting results only; empty otherwise. */
  rows: StaffTicketRow[];
}

export interface ConfirmInput {
  requestId: string;
  ticketIds: string[];
  scheduledOn: string;
  startTime: string;
  timeZoneId: string;
  placeName: string;
  placeAddress: string;
}

export interface SaveResultsInput {
  ticketId: string;
  measuredOn: string;
  results: { measure: string; value?: string; notation?: FacilityNotation }[];
}
