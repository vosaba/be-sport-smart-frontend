// The 'guest' kind of AthleteSource, as B3b leaves it: an empty card. G6-C3 replaces this file's hook with the real
// guest source (device card + stateless evaluation, src/features/guest/guestSource.ts). Until then G1's Scorecard
// shows today's EvaluationDashboard for guests, as it does when the guest source is empty.
import { useMemo } from 'react';

import { saveError } from '../../api/errors';
import { type AthleteSource, DEFAULT_REMEASURE_AFTER_DAYS } from '../../domain/athlete';

/** The code a save rejects with until G6 builds the guest card. */
export const GUEST_CARD_NOT_READY = 'GuestCardNotReady';

export function useGuestSource(): AthleteSource {
  return useMemo<AthleteSource>(() => ({
    kind: 'guest',
    status: 'ready',
    athleteId: null,
    remeasureAfterDays: DEFAULT_REMEASURE_AFTER_DAYS,
    athlete: null,
    latest: {},
    results: null,
    readOnly: false,
    save: () => Promise.reject(saveError('invalid', { code: GUEST_CARD_NOT_READY })),
    refresh: () => Promise.resolve(),
    loadHistory: () => Promise.resolve([]),
  }), []);
}
