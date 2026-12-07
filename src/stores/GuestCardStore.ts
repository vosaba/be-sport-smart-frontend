// The guest card (G6-C3): one child's card kept on this device, in localStorage under `bss.guestCard.v1`. A visitor
// who isn't signed in starts a card with the welcome sheet (name, birth month and year, gender) and stamps boxes; the
// guest source (src/features/guest/guestSource.ts) turns it into the same AthleteSource a signed-in parent has.
// G6-C4 reads it to save the card as the first athlete on sign-up (`importedAthleteId`, `filledCount`, `clear`).
//
// Age and gender are never in `values`: they come from the profile (birth month and year, gender), exactly as for an
// athlete. Facility measures are never stored (a coach measures them). Nothing here calls the server.
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Notation } from '../domain/athlete';
import { now } from '../domain/clock';
import { isoDate } from '../domain/dates';
import { PROFILE_MEASURES } from '../domain/measures';

export const GUEST_CARD_KEY = 'bss.guestCard.v1';

/** The id every per-athlete call takes for the guest card (never sent to the server). */
export const GUEST_ATHLETE_ID = 'guest-card';

export const GUEST_NAME_MAX = 40;

/** One stamped box. A value or a notation, never both; `measuredOn` is the browser's local date (YYYY-MM-DD). */
export interface GuestValue {
  value?: string;
  notation?: Notation;
  measuredOn: string;
}

export interface GuestCard {
  version: 1;
  /** 1..40 characters, trimmed; null until the welcome sheet is answered. */
  name: string | null;
  birthYear: number | null;
  birthMonth: number | null;
  /** One of the gender measure's options ('Female' | 'Male'). */
  gender: string | null;
  /** Home measures only, by measure name. Never age, gender or a facility measure. */
  values: Record<string, GuestValue>;
  /** The welcome sheet was answered or skipped on this device. */
  welcomeSeen: boolean;
  /** Set by G6-C4 once the card has become an athlete, so a retry never creates a second one. */
  importedAthleteId: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export type GuestProfile = { name: string; birthYear: number; birthMonth: number; gender: string };

type Actions = {
  /** The welcome sheet's answers. Also marks the sheet as seen. */
  setProfile: (profile: GuestProfile) => void;
  /** "Skip": the card works without a profile; the sheet isn't shown again on its own. */
  skipWelcome: () => void;
  /** "Start over" (G6-C4) asks the sheet again. */
  askWelcomeAgain: () => void;
  /** A blank or whitespace value removes the entry. Age and gender are ignored (they come from the profile). */
  setValue: (measure: string, value: string, measuredOn?: string) => void;
  setNotation: (measure: string, notation: Notation, measuredOn?: string) => void;
  /** Saves stamps the way a slip sends them (the guest source's save()). */
  applyStamps: (stamps: ReadonlyArray<{ measure: string; value?: string; notation?: Notation; measuredOn: string }>) => void;
  /** Empties the card (the welcome sheet stays answered). Returns what was there, for the Undo toast. */
  clear: () => GuestCard;
  /** Puts a card back (Undo). */
  restore: (card: GuestCard) => void;
  setImportedAthleteId: (id: string | null) => void;
  /** Any profile field or value: a card worth keeping or importing. */
  hasCard: () => boolean;
  /** Boxes holding a value (notations don't count). */
  filledCount: () => number;
};

export type GuestCardStore = GuestCard & Actions;

const emptyCard = (welcomeSeen = false): GuestCard => ({
  version: 1, name: null, birthYear: null, birthMonth: null, gender: null, values: {}, welcomeSeen,
  importedAthleteId: null, createdAt: null, updatedAt: null,
});

const snapshot = (s: GuestCard): GuestCard => ({
  version: 1, name: s.name, birthYear: s.birthYear, birthMonth: s.birthMonth, gender: s.gender,
  values: Object.fromEntries(Object.entries(s.values).map(([k, v]) => [k, { ...v }])),
  welcomeSeen: s.welcomeSeen, importedAthleteId: s.importedAthleteId, createdAt: s.createdAt, updatedAt: s.updatedAt,
});

const stamp = (): string => now().toISOString();
const isProfile = (measure: string) => (PROFILE_MEASURES as readonly string[]).includes(measure);

/** A name as the card keeps it: trimmed, 1..40 characters; otherwise null. */
export function cleanGuestName(name: string): string | null {
  const trimmed = name.trim();
  return trimmed.length >= 1 && trimmed.length <= GUEST_NAME_MAX ? trimmed : null;
}

export const useGuestCardStore = create<GuestCardStore>()(
  persist(
    (set, get) => {
      const touch = (patch: Partial<GuestCard>) => set((s) => ({ ...patch, createdAt: s.createdAt ?? stamp(), updatedAt: stamp() }));
      const put = (measure: string, entry: GuestValue | null) => {
        if (isProfile(measure)) return;
        const values = { ...get().values };
        if (entry) values[measure] = entry;
        else delete values[measure];
        touch({ values });
      };
      const today = () => isoDate(now());

      return {
        ...emptyCard(),
        setProfile: ({ name, birthYear, birthMonth, gender }) => {
          touch({ name: cleanGuestName(name), birthYear, birthMonth, gender, welcomeSeen: true });
        },
        skipWelcome: () => set({ welcomeSeen: true }),
        askWelcomeAgain: () => set({ welcomeSeen: false }),
        setValue: (measure, value, measuredOn) => {
          const text = value.trim();
          put(measure, text === '' ? null : { value: text, measuredOn: measuredOn ?? today() });
        },
        setNotation: (measure, notation, measuredOn) => put(measure, { notation, measuredOn: measuredOn ?? today() }),
        applyStamps: (stamps) => {
          for (const s of stamps) {
            if (s.notation) get().setNotation(s.measure, s.notation, s.measuredOn);
            else get().setValue(s.measure, s.value ?? '', s.measuredOn);
          }
        },
        clear: () => {
          const before = snapshot(get());
          set({ ...emptyCard(true), importedAthleteId: null });
          return before;
        },
        restore: (card) => set({ ...snapshot(card) }),
        setImportedAthleteId: (id) => set({ importedAthleteId: id }),
        hasCard: () => {
          const s = get();
          return s.name !== null || s.birthYear !== null || s.birthMonth !== null || s.gender !== null || Object.keys(s.values).length > 0;
        },
        filledCount: () => Object.values(get().values).filter((v) => v.value !== undefined && v.value !== '').length,
      };
    },
    {
      name: GUEST_CARD_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      // Only the card's fields are stored, never the actions.
      partialize: (s): GuestCard => snapshot(s),
    },
  ),
);

/** A plain read of the card (no actions), for code outside React. */
export const readGuestCard = (): GuestCard => snapshot(useGuestCardStore.getState());

// ---------------------------------------------------------------------------------------------------- migration

const OLD_KEY = 'measure-values-store';
/** Measures a coach takes: never kept on the card (today's old store could hold them as home boxes). */
const OLD_FACILITY = ['shuttle_run', 'throw', 'kick'];

/**
 * From today's guest path (MeasureValuesStore, sessionStorage `measure-values-store`): when there is no guest card
 * yet and the old store holds values, copy them in (a `gender` value moves to the profile, an `age` value is dropped
 * because a birth month and year can't be derived from it; the welcome sheet then asks), and remove the old key. The
 * old key is removed whether or not anything was copied: nothing reads it any more. Runs once at start-up.
 */
export function migrateOldGuestValues(): void {
  if (typeof sessionStorage === 'undefined') return;
  const raw = sessionStorage.getItem(OLD_KEY);
  if (raw === null) return;
  try {
    if (!useGuestCardStore.getState().hasCard()) {
      const stored = JSON.parse(raw) as { state?: { measureValues?: { name?: unknown; value?: unknown }[] } };
      const list = Array.isArray(stored.state?.measureValues) ? stored.state.measureValues : [];
      const on = isoDate(now());
      const state = useGuestCardStore.getState();
      for (const item of list) {
        if (typeof item?.name !== 'string' || typeof item.value !== 'string' || item.value.trim() === '') continue;
        if (item.name === 'gender') {
          if (item.value === 'Female' || item.value === 'Male') useGuestCardStore.setState({ gender: item.value });
        } else if (item.name !== 'age' && !OLD_FACILITY.includes(item.name)) {
          state.setValue(item.name, item.value, on);
        }
      }
    }
  } catch {
    // An unreadable old store is simply dropped.
  }
  sessionStorage.removeItem(OLD_KEY);
}

migrateOldGuestValues();
