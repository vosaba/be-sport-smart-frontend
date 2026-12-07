import { describe, expect, it } from 'vitest';

import { athleteCombineDay, combineDayStatus } from './combineDayStatus';
import type { CombineDayRequest, CombineDayTicket } from './types';

const ticket = (over: Partial<CombineDayTicket> = {}): CombineDayTicket => ({
  id: 't1', athleteId: 'mia-id', status: 'Requested', scheduledOn: null, startTime: null, timeZoneId: null, startsAtUtc: null,
  placeName: null, placeAddress: null, resultsEnteredAt: null, results: null, cancelledAt: null, cancelReason: null, parentReason: null, ...over,
});
const request = (tickets: CombineDayTicket[], over: Partial<CombineDayRequest> = {}): CombineDayRequest => ({
  id: 'r1', createdAt: '2026-12-01T10:00:00Z', requestedOn: '2026-12-01', zip: '12345', preferredDays: ['Sat'], phone: '+15550100',
  contacted: false, tickets, ...over,
});
const NOW = new Date('2026-12-07T12:00:00Z');
const booked = { status: 'Confirmed', scheduledOn: '2026-12-12', startTime: '10:30', startsAtUtc: '2026-12-12T15:30:00Z', placeName: 'Riverside Gym' } as const;

describe('combineDayStatus', () => {
  it('is none without requests, for no athlete and for an athlete with no ticket', () => {
    expect(combineDayStatus([], 'mia-id', NOW).state).toBe('none');
    expect(combineDayStatus([request([ticket()])], null, NOW).state).toBe('none');
    expect(combineDayStatus([request([ticket()])], 'leo-id', NOW).state).toBe('none');
  });

  it('Requested is requested, with the day it was asked', () => {
    expect(combineDayStatus([request([ticket()])], 'mia-id', NOW)).toMatchObject({ state: 'requested', requestedOn: '2026-12-01', askedToMove: false });
  });

  it('RescheduleRequested is requested and asked to move', () => {
    const s = athleteCombineDay([request([ticket({ ...booked, status: 'RescheduleRequested' })])], 'mia-id', NOW);
    expect(s.kind).toBe('askedToMove');
    expect(s.status).toMatchObject({ state: 'requested', askedToMove: true, scheduledOn: '2026-12-12' });
  });

  it('Confirmed is confirmed with the visit, and the local start time', () => {
    expect(combineDayStatus([request([ticket({ ...booked })])], 'mia-id', NOW)).toEqual({
      state: 'confirmed', requestedOn: '2026-12-01', scheduledOn: '2026-12-12', startsAt: '2026-12-12T15:30:00Z', startTime: '10:30',
      placeName: 'Riverside Gym', askedToMove: false, resultsPending: false,
    });
  });

  it('Confirmed turns resultsPending once the start has passed', () => {
    const later = new Date('2026-12-12T15:30:00Z');
    expect(combineDayStatus([request([ticket({ ...booked })])], 'mia-id', later)).toMatchObject({ state: 'confirmed', resultsPending: true });
    expect(athleteCombineDay([request([ticket({ ...booked })])], 'mia-id', later).kind).toBe('resultsPending');
  });

  it('Completed is results, and so is a Confirmed ticket with results entered', () => {
    expect(combineDayStatus([request([ticket({ ...booked, status: 'Completed' })])], 'mia-id', NOW).state).toBe('results');
    expect(combineDayStatus([request([ticket({ ...booked, resultsEnteredAt: '2026-12-13T10:00:00Z' })])], 'mia-id', NOW).state).toBe('results');
  });

  it('an open ticket wins over an older Completed one', () => {
    const old = request([ticket({ id: 'old', ...booked, status: 'Completed' })], { id: 'r0', createdAt: '2026-06-01T10:00:00Z' });
    const open = request([ticket({ id: 'new' })], { id: 'r2', createdAt: '2026-12-05T10:00:00Z' });
    expect(athleteCombineDay([old, open], 'mia-id', NOW)).toMatchObject({ kind: 'requested', ticket: { id: 'new' } });
  });

  it('with no open ticket the newest Completed shows', () => {
    const a = request([ticket({ id: 'a', status: 'Completed' })], { id: 'ra', createdAt: '2026-05-01T10:00:00Z' });
    const b = request([ticket({ id: 'b', status: 'Completed' })], { id: 'rb', createdAt: '2026-09-01T10:00:00Z' });
    expect(athleteCombineDay([a, b], 'mia-id', NOW)).toMatchObject({ kind: 'results', ticket: { id: 'b' } });
  });

  it('a cancelled ticket counts as none in the status and is told apart on the card', () => {
    const s = athleteCombineDay([request([ticket({ status: 'Cancelled', cancelReason: 'NotInArea' })])], 'mia-id', NOW);
    expect(s.kind).toBe('cancelled');
    expect(s.status.state).toBe('none');
  });

  it('staff in touch on a plain request reads inTouch', () => {
    expect(athleteCombineDay([request([ticket()], { contacted: true })], 'mia-id', NOW).kind).toBe('inTouch');
  });
});
