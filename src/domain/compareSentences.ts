// "What separates them" (G2-C5; p07 B): up to three plain sentences the table adds up to, built from the picked sports'
// levels and the athlete's card. Pure: no React, no store; static i18n `compare.sentence.*` through the Translate
// the page passes (the English defaults below are the same words as public/locales/en; a test keeps the two the same).
// Copy from p07 B; the lines it doesn't draw are marked "proposed" (README architect decision 13).
//
// 1. Lean sets: for each sport its two highest-level home measures among "where they differ" (level 2 or more; ties by
//    the larger spread, then measure order). Sports with the same set share a sentence. The first sentence is the first
//    picked sport's set; later sets read "instead".
// 2. After each lean sentence what the card holds for those measures: stamped (with the values the first time), or
//    still open.
// 3. Combine Day: the timed event with the highest level held by one sport alone and no value on the card.
import type { CombineDayPhase } from '../features/scorecard/combineDayPhase';

import type { TapeModel, TapeRow } from './compare';
import { isProfileMeasure } from './measures';
import { defaultsOnly, type Translate } from './translate';

const TEXT = {
  leanOne: '{{sports}} leans on {{measures}}.',
  leanMany: '{{sports}} lean on {{measures}}.',
  leanOneInstead: '{{sports}} leans on {{measures}} instead.',
  leanManyInstead: '{{sports}} lean on {{measures}} instead.',
  stampedBoth: 'Both are stamped: {{first}} and {{second}}.',
  stampedBothToo: 'Both are stamped too.',
  stampedBothShort: 'Both are stamped.',
  stampedOne: 'It is stamped: {{value}}.',
  stampedOneToo: 'It is stamped too.',
  stampedOneShort: 'It is stamped.',
  // Proposed: not drawn.
  open: '{{measures}} {{is}} still open on {{name}}’s card.',
  openNoName: '{{measures}} {{is}} still open on your card.',
  is: 'is',
  are: 'are',
  combine: '{{sport}} uses {{measure}} most. It is {{when}} Combine Day, so its place may still move.',
  combineShort: '{{sport}} uses {{measure}} most; it is {{when}} Combine Day.',
  whenRequested: 'requested for',
  whenBooked: 'booked for',
  whenMeasured: 'measured at',
  // Proposed: not drawn.
  combineWaiting: '{{sport}} uses {{measure}} most. It was measured at Combine Day; results are on their way.',
  combineWaitingShort: '{{sport}} uses {{measure}} most; results from Combine Day are on their way.',
  same: 'These sports lean on the same measures, so the scores decide the order.',
  barsOnly: 'The bars below show where they differ.',
  listAnd: '{{rest}} and {{last}}',
  listSeparator: ', ',
} as const;

export type CompareSentenceKey = keyof typeof TEXT;

/** The sentences' English defaults (`compare.sentence.*` in public/locales/en). */
export const COMPARE_SENTENCE_TEXT: Readonly<Record<CompareSentenceKey, string>> = TEXT;

const say = (key: CompareSentenceKey, t: Translate, options: Record<string, unknown> = {}) =>
  t(`compare.sentence.${key}`, { defaultValue: TEXT[key], ...options });

/** "a", "a and b", "a, b and c". */
export function andList(items: readonly string[], t: Translate = defaultsOnly): string {
  if (items.length < 2) return items.join('');
  return say('listAnd', t, { rest: items.slice(0, -1).join(say('listSeparator', t)), last: items[items.length - 1] });
}

const upperFirst = (s: string): string => (s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s);

/** One list item of the card: the sport names (drawn bold) and the rest of the text. `text` = lead + rest. */
export interface SentenceItem {
  lead: string;
  rest: string;
  text: string;
}

export interface SentenceSport {
  /** "Volleyball". */
  name: string;
}

export interface SentenceInput {
  /** The picked sports in pick order, one per level in the rows. */
  sports: readonly SentenceSport[];
  tape: TapeModel;
  /** Timed events (they never form a lean set; sentence 3 is about them). */
  atFacility: (measure: string) => boolean;
  /** Measure order, for naming and ordering the measures of a set. */
  order: readonly string[];
  /** "height", "wing span": the measure's short label in lower case. */
  nameOf: (measure: string) => string;
  /** "the shuttle run", "throw speed": for sentence 3 (static i18n `compare.measureInSentence.<measure>`). */
  inSentence: (measure: string) => string;
  /** The card's value as text ("148 cm"); null when the card holds none (empty, Not sure, Didn't test, timed event waiting). */
  valueText: (measure: string) => string | null;
  /** G5's phase for the timed events; `none` while G5 isn't built. */
  phase: CombineDayPhase;
  /** The athlete's name; null for a guest card without one. */
  athleteName: string | null;
  /** Phone: no values, no "too" sentence. */
  short?: boolean;
  t?: Translate;
}

interface LeanSet {
  /** Sport indexes (pick order) that share it. */
  sports: number[];
  /** Measures in measure order. */
  measures: string[];
}

/** A sport's lean set: its two highest-level home measures among the rows where the sports differ (level 2 or more). */
function leanMeasures(sportIndex: number, differ: readonly TapeRow[], input: SentenceInput): string[] {
  const at = new Map(input.order.map((m, i) => [m, i]));
  const rank = (m: string) => at.get(m) ?? Number.MAX_SAFE_INTEGER;
  return differ
    .filter((row) => row.levels[sportIndex] >= 2 && !isProfileMeasure(row.measure) && !input.atFacility(row.measure))
    .sort((a, b) => b.levels[sportIndex] - a.levels[sportIndex] || b.spread - a.spread || rank(a.measure) - rank(b.measure))
    .slice(0, 2)
    .map((row) => row.measure)
    .sort((a, b) => rank(a) - rank(b));
}

/** The lean sets, in the order the sentences read: the first sport's, then the next sport's not yet covered, in pick order. */
export function leanSets(input: SentenceInput): LeanSet[] {
  const sets: LeanSet[] = [];
  input.sports.forEach((_, i) => {
    const measures = leanMeasures(i, input.tape.differ, input);
    if (measures.length === 0) return;
    const key = measures.join('|');
    const same = sets.find((s) => s.measures.join('|') === key);
    if (same) same.sports.push(i);
    else sets.push({ sports: [i], measures });
  });
  return sets;
}

/** The sentence item for one lean set, with what the card holds for its measures. */
function leanItem(set: LeanSet, first: boolean, stampedBefore: boolean, input: SentenceInput): { item: SentenceItem; stamped: boolean } {
  const t = input.t ?? defaultsOnly;
  const short = input.short ?? false;
  const lead = andList(set.sports.map((i) => input.sports[i].name), t);
  const measures = andList(set.measures.map(input.nameOf), t);
  const key = set.sports.length > 1
    ? (first ? 'leanMany' : 'leanManyInstead')
    : (first ? 'leanOne' : 'leanOneInstead');
  const lean = say(key, t, { sports: lead, measures });

  const values = set.measures.map((m) => ({ measure: m, value: input.valueText(m) }));
  const open = values.filter((v) => v.value === null).map((v) => v.measure);
  let status = '';
  let stamped = false;
  if (open.length > 0) {
    status = say(input.athleteName ? 'open' : 'openNoName', t, {
      measures: upperFirst(andList(open.map(input.nameOf), t)), is: say(open.length === 1 ? 'is' : 'are', t), name: input.athleteName ?? '',
    });
  } else {
    stamped = true;
    const both = values.length > 1;
    if (stampedBefore) status = short ? '' : say(both ? 'stampedBothToo' : 'stampedOneToo', t);
    else if (short) status = say(both ? 'stampedBothShort' : 'stampedOneShort', t);
    else if (both) status = say('stampedBoth', t, { first: values[0].value, second: values[1].value });
    else status = say('stampedOne', t, { value: values[0].value });
  }
  const text = status ? `${lean} ${status}` : lean;
  return { item: split(lead, text), stamped };
}

/** Sentence 3: the timed event one sport alone uses most, while the card has no value for it. */
function combineItem(input: SentenceInput): SentenceItem | null {
  const t = input.t ?? defaultsOnly;
  const candidates = input.tape.differ.filter((row) => input.atFacility(row.measure) && input.valueText(row.measure) === null)
    .map((row) => {
      const max = Math.max(...row.levels);
      const holders = row.levels.flatMap((l, i) => (l === max ? [i] : []));
      return { row, max, holders };
    })
    .filter((c) => c.holders.length === 1);
  if (candidates.length === 0) return null;
  // The highest level wins; the table's order (spread, then measure order) breaks ties, because `differ` is in it.
  const best = candidates.reduce((a, b) => (b.max > a.max ? b : a));
  const sport = input.sports[best.holders[0]].name;
  const measure = input.inSentence(best.row.measure);
  const short = input.short ?? false;
  let text: string;
  if (input.phase === 'resultsPending') text = say(short ? 'combineWaitingShort' : 'combineWaiting', t, { sport, measure });
  else {
    const when = say(input.phase === 'requested' ? 'whenRequested' : input.phase === 'booked' ? 'whenBooked' : 'whenMeasured', t);
    text = say(short ? 'combineShort' : 'combine', t, { sport, measure, when });
  }
  return split(sport, text);
}

function split(lead: string, text: string): SentenceItem {
  return text.startsWith(lead) ? { lead, rest: text.slice(lead.length), text } : { lead: '', rest: text, text };
}

/**
 * The card's sentences: lean sentences with their status line, then Combine Day, at most three in all (a third lean
 * sentence takes the room of the Combine Day one: the table still shows that timed event's state). Nothing is built
 * from missing levels: the caller shows "Working out what each sport uses…" instead while profiles aren't ready.
 */
export function compareSentences(input: SentenceInput): SentenceItem[] {
  const t = input.t ?? defaultsOnly;
  if (input.tape.differ.length === 0) return [split('', say('same', t))];
  const items: SentenceItem[] = [];
  let stampedBefore = false;
  leanSets(input).forEach((set, i) => {
    const { item, stamped } = leanItem(set, i === 0, stampedBefore, input);
    items.push(item);
    stampedBefore ||= stamped;
  });
  const combine = combineItem(input);
  if (combine) items.push(combine);
  if (items.length === 0) return [split('', say('barsOnly', t))];
  return items.slice(0, 3);
}
