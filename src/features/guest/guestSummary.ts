// What the way-in pages and the account prompt say about the guest's card (G6-C4): the filled boxes' labels in
// scorecard order, and the source G6-C2's sign-in pages read (`registerGuestCardSummary`). Pure reads of the card.
import type { Measure } from '../../api/core';
import { isProfileMeasure, measureLabel } from '../../domain/measures';
import { type GuestCard, useGuestCardStore } from '../../stores/GuestCardStore';
import type { GuestCardSummary, GuestCardSummarySource } from '../auth/authExtensions';
import { EVENT_MEASURES } from '../scorecard/events';

/** The card's home boxes that hold a value (notations don't count), in scorecard order: M, A, R, then any other. */
export function filledBoxNames(card: Pick<GuestCard, 'values'>): string[] {
  const filled = Object.entries(card.values)
    .filter(([name, v]) => !isProfileMeasure(name) && v.value !== undefined && v.value.trim() !== '')
    .map(([name]) => name);
  const order = [...EVENT_MEASURES.M, ...EVENT_MEASURES.A, ...EVENT_MEASURES.R];
  const rank = (name: string) => {
    const i = order.indexOf(name);
    return i === -1 ? order.length : i;
  };
  return filled.sort((a, b) => rank(a) - rank(b));
}

type Translate = (key: string, options: { defaultValue: string }) => string;

export const filledBoxLabels = (card: Pick<GuestCard, 'values'>, t: Translate): string[] =>
  filledBoxNames(card).map((name) => measureLabel(name, t));

/** A card worth keeping or importing: a profile answer or a value (the store's own `hasCard`, as a plain read). */
export const cardHasContent = (card: Pick<GuestCard, 'name' | 'birthYear' | 'birthMonth' | 'gender' | 'values'>): boolean =>
  card.name !== null || card.birthYear !== null || card.birthMonth !== null || card.gender !== null || Object.keys(card.values).length > 0;

/** True when no measure list is needed to tell a box is a home box: the three facility names the old store could hold. */
const FACILITY_FALLBACK = ['shuttle_run', 'throw', 'kick'];

/** The names a signed-in athlete may be sent: home measures only, never age, gender or a facility measure. */
export function isSavableMeasure(name: string, measures: readonly Measure[]): boolean {
  if (isProfileMeasure(name)) return false;
  const measure = measures.find((m) => m.name === name);
  return measure ? !measure.atFacility : !FACILITY_FALLBACK.includes(name);
}

/** The source for `registerGuestCardSummary`: the card on this device, worded with `t` (null with nothing to say). */
export function guestCardSummarySource(t: Translate): GuestCardSummarySource {
  let key = '';
  let last: GuestCardSummary | null = null;
  return {
    subscribe: (onChange) => useGuestCardStore.subscribe(onChange),
    getSnapshot: () => {
      const { name, gender, values } = useGuestCardStore.getState();
      const labels = filledBoxLabels({ values }, t);
      const next = `${name ?? ''}|${gender ?? ''}|${labels.join(',')}`;
      if (next === key) return last;
      key = next;
      last = (name ?? '').trim() === '' && labels.length === 0 ? null : { name: name ?? '', gender, filledBoxes: labels };
      return last;
    },
  };
}
