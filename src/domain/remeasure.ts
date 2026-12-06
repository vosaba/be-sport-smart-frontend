// "Time to measure again" (G1-C2; used by G1-C7's notifications, G3 and G4's next step). The interval comes from
// the backend (GetAthletes.remeasureAfterDays, config RemeasureAfterDays = 90); the frontend keeps no constant of
// its own. The last height date is GetAthletes.latest.lastHeightOn (Not sure and Didn't test rows don't count).
import { addDays, isoDate, type DateInput } from './dates';

export type RemeasureInput = {
  /** YYYY-MM-DD of the newest height, or null when there is none. */
  lastHeightOn: string | null | undefined;
  remeasureAfterDays: number;
  /** The parent's local today (a Date from the clock, or YYYY-MM-DD). */
  today: DateInput;
};

export type RemeasureDue = {
  due: boolean;
  /** lastHeightOn + remeasureAfterDays, YYYY-MM-DD; null without a height. */
  dueOn: string | null;
};

/** Due when lastHeightOn + remeasureAfterDays ≤ today. No height → not due. */
export function remeasureDue({ lastHeightOn, remeasureAfterDays, today }: RemeasureInput): RemeasureDue {
  if (!lastHeightOn) return { due: false, dueOn: null };
  const dueOn = addDays(lastHeightOn, remeasureAfterDays);
  return { due: dueOn <= isoDate(today), dueOn };
}
