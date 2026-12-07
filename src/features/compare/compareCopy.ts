// Compare's words (G2-C5), static i18n `compare.*` (the sentences' are `compare.sentence.*`, in
// src/domain/compareSentences.ts; sentence names of measures are `compare.measureInSentence.<measure>`). Pure: pages
// pass the static namespace's `t` (wrapped as a Translate); without it the English defaults below are used (the same
// words as public/locales/en; a test keeps the two the same). Copy from p05 A, p07 B and the G2 scope; lines the designs
// didn't draw are marked "proposed" (README architect decision 13).
import { MAX_PICKS } from '../../domain/compare';
import { defaultsOnly, type Translate } from '../../domain/translate';

const TEXT = {
  // The tick box column and its boxes (p05 A).
  column: 'Compare',
  tick: 'Compare {{sport}}',
  note: 'Tick 2 or 3 sports to compare them.',
  // The bar (p05 A desktop 3 and phone 3).
  bar: 'Compare',
  remove: 'Remove {{sport}}',
  slotTick: 'Tick 2 or 3 sports',
  slotOptional: 'Pick one more (optional)',
  clear: 'Clear',
  go: 'Compare',
  goN: 'Compare {{count}} sports',
  pickMore: 'Pick 1 more',
  // Said to screen readers when a pick is added or removed.
  picked: '{{count}} of {{max}} sports picked',
  // Proposed: the page map's "limit reached" state.
  limit: 'Up to {{max}} sports. Remove one to swap.',
  // "Compare with…" in a sport's actions row.
  withButton: 'Compare with…',
  // The tale of the tape (p07 B).
  title: 'Tale of the tape',
  lead: '{{sports}} for {{name}}.',
  leadNoName: '{{sports}}.',
  phoneLeadTwo: 'Two sports for {{name}}, side by side.',
  phoneLeadThree: 'Three sports for {{name}}, side by side.',
  phoneLeadTwoNoName: 'Two sports, side by side.',
  phoneLeadThreeNoName: 'Three sports, side by side.',
  back: 'Back to standings',
  backRow: 'Standings',
  change: 'Change sports',
  separates: 'What separates them',
  bars: 'The bars',
  barsText: 'A longer bar means the sport leans on that measure more. The longest bar in a row is gold.',
  caption: 'Tale of the tape for {{name}}',
  captionNoName: 'Tale of the tape',
  differ: 'Where they differ',
  agree: 'Where they agree',
  place: 'No. {{rank}} · {{score}}',
  placeNone: 'No. —',
  // The row's bars say their level in words for screen readers.
  levelHidden: '{{sport}}: {{level}}',
  // "None of the three uses: face type, blood type." The scope words two sports as "None of the two uses"; "Neither uses"
  // reads better, so that is what this says (reported as a deviation).
  noneTwo: 'Neither uses: {{list}}.',
  noneThree: 'None of the three uses: {{list}}.',
  // Proposed: the scope's "Profiles not ready" line.
  loading: 'Working out what each sport uses…',
  // Proposed: a sport the server couldn't profile.
  unprofiled: '{{list}}: what it uses isn’t worked out yet, so its bars are empty.',
} as const;

export type CompareTextKey = keyof typeof TEXT;

/** The English defaults (`compare.*` in public/locales/en, sentences and measure names aside). */
export const COMPARE_TEXT: Readonly<Record<CompareTextKey, string>> = TEXT;

export const cmpText = (key: CompareTextKey, t: Translate = defaultsOnly, options: Record<string, unknown> = {}): string =>
  t(`compare.${key}`, { defaultValue: TEXT[key], ...options });

/** "Up to 3 sports. Remove one to swap." */
export const limitText = (t: Translate = defaultsOnly) => cmpText('limit', t, { max: MAX_PICKS });

/** The ticks' names: "Compare Volleyball". */
export const tickLabel = (sport: string, t: Translate = defaultsOnly) => cmpText('tick', t, { sport });

/** "Compare 3 sports". */
export const goLabel = (count: number, t: Translate = defaultsOnly) => cmpText('goN', t, { count });

/** The phone's sub-title: "Three sports for Mia, side by side." */
export function phoneLeadText(count: number, name: string | null, t: Translate = defaultsOnly): string {
  const base = count === 2 ? 'phoneLeadTwo' : 'phoneLeadThree';
  return name ? cmpText(base, t, { name }) : cmpText(`${base}NoName` as CompareTextKey, t);
}

/** The desktop lead: "Volleyball, Swimming and Basketball for Mia." */
export const leadText = (sports: string, name: string | null, t: Translate = defaultsOnly) =>
  (name ? cmpText('lead', t, { sports, name }) : cmpText('leadNoName', t, { sports }));

export const captionText = (name: string | null, t: Translate = defaultsOnly) =>
  (name ? cmpText('caption', t, { name }) : cmpText('captionNoName', t));

export const placeText = (rank: number | null, score: number | null, t: Translate = defaultsOnly) =>
  (rank === null || score === null ? cmpText('placeNone', t) : cmpText('place', t, { rank, score: score.toFixed(2) }));

export const noneText = (count: number, list: string, t: Translate = defaultsOnly) =>
  cmpText(count === 2 ? 'noneTwo' : 'noneThree', t, { list });

/** Sentence names for the timed events (static i18n `compare.measureInSentence.<measure>`). */
export const MEASURE_IN_SENTENCE: Readonly<Record<string, string>> = {
  shuttle_run: 'the shuttle run',
  throw: 'throw speed',
  kick: 'kick speed',
};

/** A measure's name inside a sentence: the static key, else the lower-case short label. */
export function inSentenceText(measure: string, lowerLabel: string, t: Translate = defaultsOnly): string {
  return t(`compare.measureInSentence.${measure}`, { defaultValue: MEASURE_IN_SENTENCE[measure] ?? lowerLabel });
}
