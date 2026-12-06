// The athlete form's rules (G4-C3), checked in the browser before the B2 commands check them again. The server also
// refuses ages outside the age measure's range (5 to 18, floored to the half year) and plays that aren't in the B4
// catalogue; those answers show at the top of the form (serverErrors.ts).
import { z } from 'zod';

import type { AthleteInput } from '../../../api/athletes';
import type { Athlete, Gender, Play } from '../../../domain/athlete';
import { type AthleteColour, athleteColourNames } from '../../../theme/vh/tokens';

export const NAME_MAX = 40;
export const PLAYS_MAX = 5;
/** Birth years offered: this year back to this year − 25 (B2's `today-25 .. today`). */
export const OLDEST_BIRTH_YEAR_OFFSET = 25;

export type AthleteFormMode = 'add' | 'edit';

/** The form's values. Birth month and year are '' until picked (the selects' "Month" and "Year"). */
export interface AthleteFormValues {
  name: string;
  birthMonth: number | '';
  birthYear: number | '';
  gender: Gender | '';
  plays: Play[];
  colour: AthleteColour;
  consent: boolean;
}

/** What callers may prefill (G6's guest card import passes some of these to openAdd). */
export type AthleteInitialValues = Partial<Omit<AthleteFormValues, 'consent'>>;

/** Error keys (i18n: family.athletes.errors.<key>). */
export const formErrors = {
  nameRequired: 'nameRequired',
  nameTooLong: 'nameTooLong',
  monthRequired: 'monthRequired',
  yearRequired: 'yearRequired',
  yearRange: 'yearRange',
  birthInFuture: 'birthInFuture',
  genderRequired: 'genderRequired',
  playsMax: 'playsMax',
  playsDuplicate: 'playsDuplicate',
  playsUnknown: 'playsUnknown',
  positionUnknown: 'positionUnknown',
  colour: 'colour',
  consent: 'consent',
} as const;

/** The catalogue as the schema needs it: each sport key with its position keys. Null while it loads. */
export type PlaysCatalogue = ReadonlyMap<string, readonly string[]> | null;

export interface SchemaOptions {
  mode: AthleteFormMode;
  /** Today in the parent's local time (the birth month may not be after this month). */
  today: Date;
  /** Checks plays against the catalogue when given (the server checks again either way). */
  catalogue?: PlaysCatalogue;
}

export function birthYears(today: Date): number[] {
  const year = today.getFullYear();
  return Array.from({ length: OLDEST_BIRTH_YEAR_OFFSET + 1 }, (_, i) => year - i);
}

export function athleteFormSchema({ mode, today, catalogue }: SchemaOptions) {
  const thisYear = today.getFullYear();
  const thisMonth = today.getMonth() + 1;
  const play = z.object({ sport: z.string().min(1), position: z.string().min(1).nullable() });

  return z.object({
    name: z.string()
      .transform((s) => s.trim())
      .pipe(z.string().min(1, formErrors.nameRequired).max(NAME_MAX, formErrors.nameTooLong)),
    birthMonth: z.union([z.literal(''), z.number().int()])
      .refine((m) => m !== '', formErrors.monthRequired)
      .refine((m) => m === '' || (m >= 1 && m <= 12), formErrors.monthRequired),
    birthYear: z.union([z.literal(''), z.number().int()])
      .refine((y) => y !== '', formErrors.yearRequired)
      .refine((y) => y === '' || (y >= thisYear - OLDEST_BIRTH_YEAR_OFFSET && y <= thisYear), formErrors.yearRange),
    gender: z.union([z.literal(''), z.enum(['Male', 'Female'])]).refine((g) => g !== '', formErrors.genderRequired),
    plays: z.array(play)
      .max(PLAYS_MAX, formErrors.playsMax)
      .superRefine((plays, ctx) => {
        const seen = new Set<string>();
        plays.forEach((p, index) => {
          if (seen.has(p.sport)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: formErrors.playsDuplicate, path: [index] });
          seen.add(p.sport);
          if (!catalogue) return;
          const positions = catalogue.get(p.sport);
          if (!positions) ctx.addIssue({ code: z.ZodIssueCode.custom, message: formErrors.playsUnknown, path: [index] });
          else if (p.position !== null && !positions.includes(p.position)) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: formErrors.positionUnknown, path: [index, 'position'] });
          }
        });
      }),
    colour: z.enum(athleteColourNames, { errorMap: () => ({ message: formErrors.colour }) }),
    consent: z.boolean(),
  }).superRefine((v, ctx) => {
    if (typeof v.birthYear === 'number' && typeof v.birthMonth === 'number' && v.birthYear === thisYear && v.birthMonth > thisMonth) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: formErrors.birthInFuture, path: ['birthMonth'] });
    }
    if (mode === 'add' && !v.consent) ctx.addIssue({ code: z.ZodIssueCode.custom, message: formErrors.consent, path: ['consent'] });
  });
}

/** Colours other athletes use: colour → their names, in family order. */
export type TakenColours = Partial<Record<AthleteColour, string[]>>;

export function takenColours(athletes: readonly Pick<Athlete, 'id' | 'name' | 'colour'>[], exceptId?: string): TakenColours {
  const taken: TakenColours = {};
  for (const a of athletes) {
    if (a.id === exceptId) continue;
    (taken[a.colour] ??= []).push(a.name);
  }
  return taken;
}

/** While a free colour remains, taken ones can't be picked; with all six used, every colour can. */
export function pickableColours(taken: TakenColours): Set<AthleteColour> {
  const free = athleteColourNames.filter((c) => !taken[c]?.length);
  return new Set(free.length > 0 ? free : athleteColourNames);
}

/** The first colour nobody uses (blue when all six are used). */
export function firstFreeColour(taken: TakenColours): AthleteColour {
  return athleteColourNames.find((c) => !taken[c]?.length) ?? athleteColourNames[0];
}

export function addDefaults(taken: TakenColours, initial: AthleteInitialValues = {}): AthleteFormValues {
  const colour = initial.colour && pickableColours(taken).has(initial.colour) ? initial.colour : firstFreeColour(taken);
  return {
    name: initial.name ?? '',
    birthMonth: initial.birthMonth ?? '',
    birthYear: initial.birthYear ?? '',
    gender: initial.gender ?? '',
    plays: (initial.plays ?? []).slice(0, PLAYS_MAX).map((p) => ({ sport: p.sport, position: p.position ?? null })),
    colour,
    consent: false,
  };
}

export function editDefaults(athlete: Athlete): AthleteFormValues {
  return {
    name: athlete.name,
    birthMonth: athlete.birthMonth,
    birthYear: athlete.birthYear,
    gender: athlete.gender,
    plays: athlete.plays.map((p) => ({ sport: p.sport, position: p.position ?? null })),
    colour: athlete.colour,
    consent: false,
  };
}

/** The B2 request fields from valid form values (name trimmed). */
export function toAthleteInput(values: AthleteFormValues): AthleteInput {
  if (values.birthMonth === '' || values.birthYear === '' || values.gender === '') throw new Error('The form is not complete');
  return {
    name: values.name.trim(),
    birthYear: values.birthYear,
    birthMonth: values.birthMonth,
    gender: values.gender,
    colour: values.colour,
    plays: values.plays.map((p) => ({ sport: p.sport, position: p.position || null })),
  };
}

export function playsCatalogue(sports: readonly { key: string; positions: readonly { key: string }[] }[] | undefined | null): PlaysCatalogue {
  if (!sports) return null;
  return new Map(sports.map((s) => [s.key, s.positions.map((p) => p.key)]));
}

/** The fields that hold a problem now (top-level names), by the same rules as the form. C4's phone steps use it. */
export function invalidFields(values: AthleteFormValues, options: SchemaOptions): Set<keyof AthleteFormValues> {
  const result = athleteFormSchema(options).safeParse(values);
  if (result.success) return new Set();
  return new Set(result.error.issues.map((issue) => issue.path[0] as keyof AthleteFormValues));
}
