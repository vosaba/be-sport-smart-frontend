// Combine Day status per athlete: the base contract's shape (01-base "Cross-group contracts"). G1-C2 declares the
// type and its default; G1-C4 adds the stub hook useCombineDayStatus(athleteId) here, returning NO_COMBINE_DAY;
// G5-C8 keeps the type and the default (it may add optional fields) and fills the hook. The Scorecard draws every
// state from this status itself (src/features/scorecard/combineDayPhase.ts); G5 only passes the status in.
import { useMemo } from 'react';

export type CombineDayState = 'none' | 'requested' | 'confirmed' | 'results';

export type CombineDayStatus = {
  state: CombineDayState;
  /** YYYY-MM-DD the request was made. */
  requestedOn?: string;
  /** YYYY-MM-DD of the confirmed visit. */
  scheduledOn?: string;
  /** Visit start time (G5). */
  startsAt?: string;
  /** Where the visit is (G5). */
  placeName?: string;
  /** Staff asked the family to move the visit; the request stays open (drawn as `requested`). */
  askedToMove: boolean;
  /** The confirmed visit time has passed and the results are not in yet. */
  resultsPending: boolean;
};

export const NO_COMBINE_DAY: CombineDayStatus = Object.freeze({ state: 'none', askedToMove: false, resultsPending: false });

// ┌────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
// │ STUB (G1-C4). G5-C8 replaces the body of useCombineDayStatus with the real hook: same name, path and type.  │
// └────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
/** Development builds only: a status in localStorage under this key (JSON) stands in for G5, for design checks. */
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

/** G5's Combine Day status for one athlete. Until G5-C8: NO_COMBINE_DAY. */
export function useCombineDayStatus(athleteId: string | null): CombineDayStatus {
  return useMemo(() => (athleteId ? devStatus() : null) ?? NO_COMBINE_DAY, [athleteId]);
}
