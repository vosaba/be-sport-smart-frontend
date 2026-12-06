// Combine Day status per athlete: the base contract's shape (01-base "Cross-group contracts"). G1-C2 declares the
// type and its default; G1-C4 adds the stub hook useCombineDayStatus(athleteId) here, returning NO_COMBINE_DAY;
// G5-C8 keeps the type and the default (it may add optional fields) and fills the hook. The Scorecard draws every
// state from this status itself (src/features/scorecard/combineDayPhase.ts); G5 only passes the status in.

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
