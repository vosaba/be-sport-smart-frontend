// Saving the guest card once the parent is signed in (G6-C4; the same path after email sign-up, sign-in, Google and
// GitHub). B2's CreateAthlete needs the parent's consent for the child, so the card always passes through G4's athlete
// form, prefilled: `openAdd(initialValues, { navigate: false })` resolves with the created athlete, or null when the
// parent cancels. Then the card's values go to the athlete through the signed-in source's save (SaveAthleteValues),
// the card is cleared, and the parent goes on. A failure keeps the card; a retry never creates a second athlete (it
// uses `importedAthleteId`). Everything here is plain code behind `ImportDeps`, so the paths are tested without a page.
import type { Measure } from '../../api/core';
import { type Athlete, MAX_ATHLETES, type StampInput } from '../../domain/athlete';
import { routes } from '../../routes';
import { safeNextPath } from '../../routing/returnPath';
import type { GuestCard } from '../../stores/GuestCardStore';
import type { AthleteInitialValues } from '../family/athletes/athleteFormSchema';

import { guestGender } from './guestCard';
import { isSavableMeasure } from './guestSummary';
import type { ImportContext } from './importContext';
import type { CardFacts, ExistingChoice, LimitChoice } from './importStore';

export type ImportResult =
  /** Nothing on the card. */
  | 'none'
  /** The athlete exists, the values are saved, the card is cleared. */
  | 'saved'
  /** The parent cancelled the athlete form: the card stays, and is asked about again at the next sign-in. */
  | 'cancelled'
  /** "Decide later" or "Keep for later": the same. */
  | 'later'
  /** The parent discarded the card. */
  | 'discarded'
  /** The values did not save: the card stays and the banner offers Retry. */
  | 'failed';

/** What the import needs from the rest of the app; GuestCardImport builds the real one. */
export interface ImportDeps {
  readCard: () => GuestCard;
  /** The signed-in parent's athletes now (the list has loaded). */
  athletes: () => readonly Athlete[];
  /** The measure list (or [] when it can't be had): decides which values may be sent. */
  measures: () => Promise<readonly Measure[]>;
  /** Labels of the card's filled boxes, in scorecard order. */
  boxLabels: (card: GuestCard) => string[];
  /** No athlete yet: go to Family and wait until "Name your first athlete" is there to serve `openAdd`. */
  showFirstAthletePage: () => Promise<void>;
  openAdd: (initialValues: AthleteInitialValues, options: { navigate: false }) => Promise<Athlete | null>;
  askExisting: (facts: CardFacts) => Promise<ExistingChoice>;
  askLimit: (facts: CardFacts, count: number) => Promise<LimitChoice>;
  setImportedAthleteId: (id: string | null) => void;
  /** `selectAthlete(id, 'link')`. */
  select: (athleteId: string) => void;
  /** The signed-in source's save (SaveAthleteValues). */
  saveValues: (athleteId: string, stamps: StampInput[]) => Promise<unknown>;
  /** Empties the card for good (no undo: the athlete has it now, or the parent discarded it). */
  clearCard: () => void;
  /** The "Mia's card is saved" toast. */
  saved: (facts: CardFacts) => void;
  go: (path: string) => void;
  /** After `intent=add-athlete`: the add dialog for the second child. */
  addAnother: () => void;
}

/** What the athlete form starts with: the card's answers (never a colour or plays; the form picks the first free colour). */
export function prefillFor(card: GuestCard): AthleteInitialValues {
  const values: AthleteInitialValues = {};
  if (card.name !== null) values.name = card.name;
  if (card.birthMonth !== null) values.birthMonth = card.birthMonth;
  if (card.birthYear !== null) values.birthYear = card.birthYear;
  const gender = guestGender(card);
  if (gender !== null) values.gender = gender;
  return values;
}

/**
 * The card's home boxes as stamps, with their own dates. Never age or gender (they come from the profile) and never a
 * facility measure (a coach measures them): B2 refuses both.
 */
export function stampsFor(card: GuestCard, measures: readonly Measure[]): StampInput[] {
  const stamps: StampInput[] = [];
  for (const [measure, v] of Object.entries(card.values)) {
    if (!isSavableMeasure(measure, measures)) continue;
    if (v.value !== undefined && v.value.trim() !== '') stamps.push({ measure, value: v.value, measuredOn: v.measuredOn });
    else if (v.notation) stamps.push({ measure, notation: v.notation, measuredOn: v.measuredOn });
  }
  return stamps;
}

/** Where the parent goes once the card is saved: `intent` first, then `next`, else the new athlete's Scorecard. */
export function destinationFor(ctx: ImportContext, athleteId: string): string {
  if (ctx.intent === 'combine-day') return `${routes.combineDay}?a=${encodeURIComponent(athleteId)}`;
  if (ctx.intent === 'add-athlete') return routes.family;
  return safeNextPath(ctx.next) ?? routes.scorecard;
}

const factsOf = (card: GuestCard, deps: ImportDeps): CardFacts => ({ name: card.name, gender: card.gender, boxes: deps.boxLabels(card) });

/** The stamps never go in one call over this many (B2 takes at most 40). */
const BATCH = 40;

export async function importGuestCard(ctx: ImportContext, deps: ImportDeps): Promise<ImportResult> {
  const card = deps.readCard();
  const hasContent = card.name !== null || card.birthYear !== null || card.birthMonth !== null || card.gender !== null
    || Object.keys(card.values).length > 0;
  if (!hasContent) return 'none';

  // A retry after a failed save: the athlete exists already.
  let athlete: Athlete | null = card.importedAthleteId
    ? deps.athletes().find((a) => a.id === card.importedAthleteId) ?? null
    : null;
  if (card.importedAthleteId && !athlete) deps.setImportedAthleteId(null);

  if (!athlete) {
    const athletes = deps.athletes();
    const facts = factsOf(card, deps);
    if (athletes.length >= MAX_ATHLETES) {
      const choice = await deps.askLimit(facts, athletes.length);
      if (choice === 'discard') {
        deps.clearCard();
        return 'discarded';
      }
      return 'later';
    }
    if (athletes.length > 0) {
      const choice = await deps.askExisting(facts);
      if (choice === 'discard') {
        deps.clearCard();
        return 'discarded';
      }
      if (choice === 'later') return 'later';
    } else {
      await deps.showFirstAthletePage();
    }
    athlete = await deps.openAdd(prefillFor(card), { navigate: false });
    if (!athlete) return 'cancelled';
    // From here a retry uses this athlete: the card never makes a second one.
    deps.setImportedAthleteId(athlete.id);
  }

  deps.select(athlete.id);
  try {
    const stamps = stampsFor(card, await deps.measures());
    for (let i = 0; i < stamps.length; i += BATCH) await deps.saveValues(athlete.id, stamps.slice(i, i + BATCH));
  } catch {
    return 'failed';
  }

  // The card is cleared only after its values are saved.
  const facts = factsOf(card, deps);
  deps.clearCard();
  deps.saved(facts);
  deps.go(destinationFor(ctx, athlete.id));
  if (ctx.intent === 'add-athlete') deps.addAnother();
  return 'saved';
}
