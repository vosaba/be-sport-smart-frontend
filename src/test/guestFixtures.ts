// Guest tests (G6-C3): the measure list ready, a guest card on the device, and the stateless evaluation answered.
import { useGuestEvaluationStore } from '../features/guest/guestEvaluation';
import { DESIGN_MEASURES } from '../features/scorecard/__fixtures__/designStates';
import { type GuestProfile, useGuestCardStore } from '../stores/GuestCardStore';
import { useMeasuresStore } from '../stores/MeasuresStore';

import type { CommandHandler } from './apiMock';

/** The stateless evaluation: every sport scores 3.2; the metric answers height_at_18 = 165 when it is asked for. */
export const evaluateComputationsHandler: CommandHandler = (body) => (
  body.type === 'Metric'
    ? [{ name: 'height_at_18', result: 165 }]
    : ['volleyball', 'rowing', 'tennis', 'basketball', 'swimming'].map((name, i) => ({ name, result: 1.7 + i * 0.6 }))
);

/**
 * A clean device: the measure list ready, no card (the welcome sheet not yet seen unless `seen`), no earlier evaluation.
 * `card` fills the profile the way the welcome sheet does (and marks it seen).
 */
export function resetGuest(card?: GuestProfile, seen = false): void {
  localStorage.clear();
  sessionStorage.clear();
  useGuestCardStore.getState().clear();
  useGuestCardStore.setState({ welcomeSeen: seen, createdAt: null, updatedAt: null });
  useGuestEvaluationStore.getState().reset();
  useMeasuresStore.setState({ status: 'ready', measures: DESIGN_MEASURES, error: null });
  if (card) useGuestCardStore.getState().setProfile(card);
}
