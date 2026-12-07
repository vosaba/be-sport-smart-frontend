// Combine Day status per athlete: the base contract's shape (01-base "Cross-group contracts"). G1-C2 declared the type
// and its default; G5-C8 (this file) derives the status from the parent's requests. The Scorecard draws every state
// from it itself (src/features/scorecard/combineDayPhase.ts); G2 and G4 do the same. This file only derives it.
import { useEffect, useMemo } from 'react';

import { now } from '../../domain/clock';
import { useAthleteStore } from '../../stores/AthleteStore';
import { useCombineDayStore } from '../../stores/CombineDayStore';

import type { CombineDayRequest, CombineDayTicket } from './types';

export type CombineDayState = 'none' | 'requested' | 'confirmed' | 'results';

export type CombineDayStatus = {
  state: CombineDayState;
  /** YYYY-MM-DD the request was made. */
  requestedOn?: string;
  /** YYYY-MM-DD of the confirmed visit (kept while the parent has asked to move it). */
  scheduledOn?: string;
  /** The visit start as an ISO instant (the ticket's `startsAtUtc`). Use `startTime` to show a time. */
  startsAt?: string;
  /** "10:30": the visit's start, local to the place. Added by G5-C8 for showing; `startsAt` is for comparing. */
  startTime?: string;
  /** Where the visit is. */
  placeName?: string;
  /** The parent asked to move the visit; the request stays open (drawn as `requested`). */
  askedToMove: boolean;
  /** The confirmed visit time has passed and the results are not in yet. */
  resultsPending: boolean;
};

export const NO_COMBINE_DAY: CombineDayStatus = Object.freeze({ state: 'none', askedToMove: false, resultsPending: false });

/** Development builds only: a status in localStorage under this key (JSON) stands in for the real one, for design checks. */
export const DEV_COMBINE_DAY_STATUS_KEY = 'bss.dev.combineDayStatus';

function devStatus(): CombineDayStatus | null {
  if (!import.meta.env.DEV) return null;
  try {
    const raw = localStorage.getItem(DEV_COMBINE_DAY_STATUS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CombineDayStatus>;
    return { ...NO_COMBINE_DAY, ...parsed };
  } catch {
    return null;
  }
}

const isOpen = (t: CombineDayTicket) => t.status === 'Requested' || t.status === 'RescheduleRequested' || t.status === 'Confirmed';
/** Completed, or a coach's results are in on a ticket that still reads Confirmed. */
const isCompleted = (t: CombineDayTicket) => t.status === 'Completed' || (t.status === 'Confirmed' && t.resultsEnteredAt !== null);

/** The kind a card shows, one per athlete. */
export type AthleteCombineDayKind = 'none' | 'requested' | 'inTouch' | 'askedToMove' | 'booked' | 'resultsPending' | 'results' | 'cancelled';

export interface AthleteCombineDay {
  kind: AthleteCombineDayKind;
  /** The ticket the card is about (null for `none`) and the request it belongs to. */
  ticket: CombineDayTicket | null;
  request: CombineDayRequest | null;
  status: CombineDayStatus;
}

const byNewest = (a: { request: CombineDayRequest }, b: { request: CombineDayRequest }) =>
  b.request.createdAt.localeCompare(a.request.createdAt);

const NONE: AthleteCombineDay = { kind: 'none', ticket: null, request: null, status: NO_COMBINE_DAY };

/** The Combine Day state of one athlete, with the ticket and request it comes from. `now` is the clock (01-base). */
export function athleteCombineDay(requests: readonly CombineDayRequest[], athleteId: string | null, now: Date): AthleteCombineDay {
  if (!athleteId) return NONE;
  const mine = requests
    .flatMap((request) => request.tickets.filter((t) => t.athleteId === athleteId).map((ticket) => ({ request, ticket })))
    .sort(byNewest);
  if (mine.length === 0) return NONE;

  // An open ticket wins (at most one per athlete).
  const open = mine.find(({ ticket }) => isOpen(ticket) && !isCompleted(ticket));
  if (open) {
    const { request, ticket } = open;
    const base = { requestedOn: request.requestedOn } as const;
    const visit = {
      ...(ticket.scheduledOn ? { scheduledOn: ticket.scheduledOn } : {}),
      ...(ticket.startsAtUtc ? { startsAt: ticket.startsAtUtc } : {}),
      ...(ticket.startTime ? { startTime: ticket.startTime } : {}),
      ...(ticket.placeName ? { placeName: ticket.placeName } : {}),
    };
    if (ticket.status === 'Confirmed') {
      const started = ticket.startsAtUtc !== null && now.getTime() >= new Date(ticket.startsAtUtc).getTime();
      return {
        kind: started ? 'resultsPending' : 'booked', ticket, request,
        status: { state: 'confirmed', ...base, ...visit, askedToMove: false, resultsPending: started },
      };
    }
    const asked = ticket.status === 'RescheduleRequested';
    return {
      kind: asked && ticket.scheduledOn ? 'askedToMove' : request.contacted ? 'inTouch' : 'requested', ticket, request,
      status: { state: 'requested', ...base, ...visit, askedToMove: asked, resultsPending: false },
    };
  }

  const done = mine.find(({ ticket }) => isCompleted(ticket));
  if (done) {
    const { request, ticket } = done;
    return {
      kind: 'results', ticket, request,
      status: {
        state: 'results', requestedOn: request.requestedOn, askedToMove: false, resultsPending: false,
        ...(ticket.scheduledOn ? { scheduledOn: ticket.scheduledOn } : {}),
        ...(ticket.placeName ? { placeName: ticket.placeName } : {}),
      },
    };
  }

  // Only cancelled tickets: the status counts them as none, the card tells the parent what happened.
  const cancelled = mine.find(({ ticket }) => ticket.status === 'Cancelled');
  return cancelled ? { kind: 'cancelled', ticket: cancelled.ticket, request: cancelled.request, status: NO_COMBINE_DAY } : NONE;
}

/** The status contract: `none`, `requested`, `confirmed` or `results`, per athlete. Pure; the hook below reads the store. */
export function combineDayStatus(requests: readonly CombineDayRequest[], athleteId: string | null, now: Date): CombineDayStatus {
  return athleteCombineDay(requests, athleteId, now).status;
}

/**
 * G5's Combine Day status for one athlete. The first call for a signed-in parent loads their requests (once per
 * session; refetched after each action and when a Combine Day notification arrives). Guests, staff and the time
 * before the first answer: NO_COMBINE_DAY. The clock is checked every minute, so a visit's start flips
 * `resultsPending` without a reload.
 */
export function useCombineDayStatus(athleteId: string | null): CombineDayStatus {
  const requests = useCombineDayStore((s) => s.requests);
  const minute = useCombineDayStore((s) => s.minute);
  const sessionKey = useAthleteStore((s) => s.sessionKey);
  useEffect(() => { useCombineDayStore.getState().ensureLoaded(sessionKey); }, [sessionKey]);
  return useMemo(() => {
    const dev = athleteId ? devStatus() : null;
    return dev ?? combineDayStatus(requests, athleteId, now());
  // `minute` is not read: it only makes the memo look at the clock again.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requests, athleteId, minute]);
}

/** One athlete's card state: the kind, the ticket and request behind it, and the status. Reads the store like the hook above. */
export function useAthleteCombineDay(athleteId: string | null): AthleteCombineDay {
  const requests = useCombineDayStore((s) => s.requests);
  const minute = useCombineDayStore((s) => s.minute);
  return useMemo(() => athleteCombineDay(requests, athleteId, now()),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [requests, athleteId, minute]);
}
