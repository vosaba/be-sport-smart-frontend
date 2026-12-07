// The Family page's slots for the chunks that come after G4-C5. Each renders nothing yet; the named chunk replaces
// the body (same name, props and place on the page), so FamilyPage itself doesn't change.
import type { ReactNode } from 'react';

import type { AthleteView } from '../../domain/athlete';
import type { FamilyResults } from '../../stores/athleteSource';
import { FamilyCombineDaySection } from '../combine-day/FamilyCombineDaySection';

import { AccountSection } from './account/AccountSection';
import { ShareLinkAction } from './ShareLinkAction';

/** Where on the page a slot is drawn: the Family layout, the one-athlete Profile, or the phone. */
export type FamilyLayout = 'family' | 'profile' | 'phone';

export interface SharedSportHintsProps {
  /** useFamilyResults()'s athletes (family order) and resultsById: the inputs of sharedSportHints(athletes, results). */
  athletes: FamilyResults['athletes'];
  resultsById: FamilyResults['resultsById'];
  layout: FamilyLayout;
}

/**
 * G4-C6: the shared-sport hints under the cards (`sharedSportHints` in src/domain/hints/, `SharedSportHint.tsx`), at
 * most three; desktop with the "{Name}’s {sport} ›" links, phone without. One athlete, or no overlap: nothing.
 */
export { SharedSportHints } from './SharedSportHint';

/** G5-C8: the "Combine Day requests" section (`FamilyCombineDaySection`), after the hints; nothing without a request. */
export function FamilyCombineDaySlot({ layout }: { layout: FamilyLayout }): ReactNode {
  return <FamilyCombineDaySection layout={layout} />;
}

/**
 * G4-C7: h2 "Account" and the account (`AccountSection`): the cards in one row ('family'), a 2 × 2 grid beside the
 * card ('profile'), rows with sheets ('phone'). Also the no-athlete page's slot (Profile, Privacy & data, Sign out;
 * layout 'none'). Three cards until G5-C4 adds Notifications.
 */
export function FamilyAccountSlot({ layout }: { layout: FamilyLayout | 'none' }): ReactNode {
  return <AccountSection layout={layout} />;
}

/** Slot `athleteCardActions`, G6-C6: "Share read-only link" for teens; "Read-only link is on · Manage". */
export function AthleteCardActions(props: { athlete: AthleteView }): ReactNode {
  return <ShareLinkAction athlete={props.athlete} />;
}
