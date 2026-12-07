// "Time to measure again" (G1-C7), worked out on the device: one item per athlete whose newest height is at least
// remeasureAfterDays old (C2's remeasureDue; GetAthletes carries lastHeightOn and the interval, so no values load).
// G5-C3 moves the same rule to the server (same id), and G5-C4 retires this source (see sources.ts).
import { shortDate } from '../../domain/dates';
import { pronounsFor } from '../../domain/pronouns';
import { remeasureDue } from '../../domain/remeasure';
import { routes } from '../../routes';

import type { NotificationContext, NotificationSource, SourceItem } from './types';

/** The item's id; a new height date retires the old item (and its read state). G5-C3's DedupKey uses the same. */
export const measureAgainId = (athleteId: string, lastHeightOn: string): string => `measure-again:${athleteId}:${lastHeightOn}`;

/** The measure the item's slip opens (B2's measure name). */
export const MEASURE_AGAIN_MEASURE = 'height';

const capitalised = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** The due athletes' items, in family order. Athletes without a height get none. */
export function measureAgainItems(context: Pick<NotificationContext, 'athletes' | 'remeasureAfterDays' | 'today' | 't'>): SourceItem[] {
  const { athletes, remeasureAfterDays, today, t } = context;
  const items: SourceItem[] = [];
  for (const athlete of athletes) {
    const lastHeightOn = athlete.latest?.lastHeightOn ?? null;
    const { due, dueOn } = remeasureDue({ lastHeightOn, remeasureAfterDays, today });
    if (!due || !lastHeightOn || !dueOn) continue;
    items.push({
      id: measureAgainId(athlete.id, lastHeightOn),
      athleteId: athlete.id,
      kind: 'measureAgain',
      title: t('notifications.measureAgain.title', { name: athlete.name }),
      body: t('notifications.measureAgain.body', {
        Possessive: capitalised(pronounsFor(athlete.gender).possessive),
        date: shortDate(lastHeightOn),
      }),
      date: dueOn,
      target: { path: routes.scorecard, entrySlip: { measure: MEASURE_AGAIN_MEASURE } },
    });
  }
  return items;
}

export class AthletesUnavailableError extends Error {
  constructor() {
    super('The athlete list could not be loaded');
    this.name = 'AthletesUnavailableError';
  }
}

export const measureAgainSource: NotificationSource = {
  id: 'measureAgain',
  async load(context) {
    // A failed GetAthletes is a failed load ("Couldn't load notifications. Try again"), never "Nothing yet".
    if (context.athletesStatus === 'error') throw new AthletesUnavailableError();
    return measureAgainItems(context);
  },
};
