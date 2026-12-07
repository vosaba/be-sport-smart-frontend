// The sport detail's verdict (G2-C4): a kind sentence or two on where one sport sits for the current athlete. Pure:
// no React, no store, no clock. Pages pass the static namespace's `t` (wrapped as a Translate); without it the English
// defaults below are used (the same words as public/locales/en, `sportDetail.verdict.*`).
//
// The copy table (G2 scope, C4 "SportVerdict"):
// - Played, rank 1: "{name} plays this" / "The closest match on {her} card so far." (+ the Combine Day sentence)
// - Played, strong tier (top1 to top3): "A strong fit from home measures; Combine Day would confirm." while Combine
//   Day is pending, else "A strong fit on {her} card."
// - Played, lower tier: "{name} plays this. Keep playing." / "On today's card {sport} sits lower, and that is fine."
//   + the open lean measures (level 3 home measures without a value) + "A ranking is one hint among many…"
// - Not played: "Not one of {name}'s sports yet" / strong: "A close match on paper. If {she} tries it…"; lower: "If
//   {she} tries it…" (proposed)
// - No score: "{name}'s card can't place {sport} yet. Fill {missing}…", the Combine Day and the age forms (proposed).
// - Nothing ranked (README decision 15: every result the same; a score but no rank): proposed, see `notRanked`.
// Profile measures (age, gender: source "Profile") are never open and never "known": the parent can't fill them.
import type { RankTier } from '../theme/vh/tokens';

import type { Gender, LatestValue, ProfileWarning } from './athlete';
import { isProfileMeasure } from './measures';
import { pronounsFor } from './pronouns';
import type { SportUse } from './sports/catalogue';
import { defaultsOnly, type Translate } from './translate';

/** What the verdict needs of a measure (GetAvailableMeasures with includeFacility, in its order). */
export interface VerdictMeasure {
  name: string;
  atFacility: boolean;
}

export interface SportVerdictInput {
  /** The athlete's name; null for a guest card without one ("your card"). */
  name: string | null;
  gender: Gender | null;
  /** The sport's display name ("Swimming"); running text lower-cases it ("swimming"). */
  sport: string;
  /** The athlete's plays name this sport (B4's row.played). */
  played: boolean;
  /** B4's row: score (null when not a number), rank (null without a score or when nothing is ranked) and tier. */
  score: number | null;
  rank: number | null;
  tier: RankTier;
  /** C2: what the sport uses, by level; null while profiles aren't ready or when the server couldn't profile it. */
  uses: readonly SportUse[] | null;
  /** C2: false while the server is still working out the levels. */
  profilesReady: boolean;
  /** B4: the measures evaluation requires (README decision 14: [] for every sport with today's config). */
  requires: readonly string[];
  /** The measure list in measure order; it says which measures are timed events (atFacility). */
  measures: readonly VerdictMeasure[];
  /** The athlete's latest values (Profile-sourced age and gender included). */
  latest: Readonly<Record<string, LatestValue>>;
  profileWarnings: readonly ProfileWarning[];
  /** A measure's short label ("Wing span"); running text lower-cases it. */
  label: (measure: string) => string;
}

export type VerdictCase = 'top' | 'strong' | 'lower' | 'notPlayedStrong' | 'notPlayedLower' | 'noScore' | 'notRanked';

export interface SportVerdict {
  case: VerdictCase;
  /** Lead: the athlete's initial in their colour when played, an info icon otherwise. */
  played: boolean;
  title: string;
  text: string;
  /** The sport uses a timed event (atFacility) the athlete has no value for. */
  combineDayPending: boolean;
  /** Level 3 home measures without a value (empty, Not sure, Didn't test), in measure order. */
  openLean: string[];
}

/** The tiers the verdict calls strong. */
export const STRONG_TIERS: readonly RankTier[] = ['top1', 'top2', 'top3'];

/** "The card only knows {her} {known} so far" while it knows this many home values or fewer. */
export const FEW_KNOWN = 3;

const TEXT = {
  playsTitle: '{{name}} plays this',
  playsTitleNoName: 'One of your sports',
  playsLowerTitle: '{{name}} plays this. Keep playing.',
  playsLowerTitleNoName: 'One of your sports. Keep playing.',
  notPlayedTitle: 'Not one of {{name}}’s sports yet',
  notPlayedTitleNoName: 'Not one of your sports yet',
  notRankedTitle: 'Not ranked yet',
  top: 'The closest match on {{her}} card so far.',
  topCombineDay: 'The timed events at Combine Day will confirm it.',
  strong: 'A strong fit on {{her}} card.',
  strongCombineDay: 'A strong fit from home measures; Combine Day would confirm.',
  lower: 'On today’s card {{sport}} sits lower, and that is fine.',
  lowerKnown: 'The card only knows {{her}} {{known}} so far; {{open}}, which {{sport}} leans on, {{isAre}} still open.',
  lowerOpen: '{{open}}, which {{sport}} leans on, {{isAre}} still open on {{her}} card.',
  lowerEnd: 'A ranking is one hint among many, and liking a sport is the best one.',
  notPlayedStrong: 'A close match on paper. If {{she}} {{tries}} it, add it to {{her}} profile and it is marked here.',
  notPlayedLower: 'If {{she}} {{tries}} it, add it to {{her}} profile and it is marked here.',
  noScoreFill: '{{name}}’s card can’t place {{sport}} yet. Fill {{missing}} to see where it fits.',
  noScoreFillNoName: 'Your card can’t place {{sport}} yet. Fill {{missing}} to see where it fits.',
  noScoreCombineDay: '{{name}}’s card can’t place {{sport}} until Combine Day measures {{missing}}.',
  noScoreCombineDayNoName: 'Your card can’t place {{sport}} until Combine Day measures {{missing}}.',
  noScoreAge: '{{name}}’s age is past what the formulas cover, so {{sport}} can’t be placed.',
  noScoreAgeNoName: 'The age is past what the formulas cover, so {{sport}} can’t be placed.',
  noScoreSome: '{{name}}’s card can’t place {{sport}} yet. Fill a few more boxes to see where it fits.',
  noScoreSomeNoName: 'Your card can’t place {{sport}} yet. Fill a few more boxes to see where it fits.',
  notRanked: 'Every sport comes out the same on {{her}} card so far, so {{sport}} has no place yet. Fill a few more boxes to see where it fits.',
  is: 'is',
  are: 'are',
  tries: 'tries',
  try: 'try',
  you: 'you',
  your: 'your',
  listAnd: '{{rest}} and {{last}}',
  listSeparator: ', ',
} as const;

/** The verdict's English defaults (`sportDetail.verdict.*` in public/locales/en; a test keeps the two the same). */
export const VERDICT_TEXT: Readonly<Record<keyof typeof TEXT, string>> = TEXT;

const say = (key: keyof typeof TEXT, t: Translate, options: Record<string, unknown> = {}) =>
  t(`sportDetail.verdict.${key}`, { defaultValue: TEXT[key], ...options });

/** "a", "a and b", "a, b and c" (static i18n `sportDetail.verdict.listAnd`, `listSeparator`). */
export function listText(items: readonly string[], t: Translate = defaultsOnly): string {
  if (items.length < 2) return items.join('');
  const separator = say('listSeparator', t);
  return say('listAnd', t, { rest: items.slice(0, -1).join(separator), last: items[items.length - 1] });
}

const hasValue = (v: LatestValue | undefined): boolean => !!v && v.value !== null && v.value !== '';

const upperFirst = (s: string): string => (s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s);

/** Index of each measure in measure order; measures the list doesn't know go last, by name. */
function inMeasureOrder(names: readonly string[], measures: readonly VerdictMeasure[]): string[] {
  const order = new Map(measures.map((m, i) => [m.name, i]));
  const at = (n: string) => order.get(n) ?? Number.MAX_SAFE_INTEGER;
  return [...new Set(names)].sort((a, b) => at(a) - at(b) || (a < b ? -1 : a > b ? 1 : 0));
}

function facilitySet(measures: readonly VerdictMeasure[]): Set<string> {
  return new Set(measures.filter((m) => m.atFacility).map((m) => m.name));
}

/** A home measure: not a timed event and not from the profile (age, gender). */
function isHome(name: string, facility: Set<string>, latest: Readonly<Record<string, LatestValue>>): boolean {
  return !facility.has(name) && !isProfileMeasure(name) && latest[name]?.source !== 'Profile';
}

type Facts = Pick<SportVerdictInput, 'uses' | 'profilesReady' | 'requires' | 'measures' | 'latest'>;

/**
 * Combine Day is pending for this sport: it uses a timed event (any level) the athlete has no value for. While the
 * levels are unknown (profiles not ready, or the sport not profiled), the required timed events count instead.
 */
export function isCombineDayPending({ uses, profilesReady, requires, measures, latest }: Facts): boolean {
  const facility = facilitySet(measures);
  const used = profilesReady && uses ? uses.map((u) => u.measure) : requires;
  return used.some((m) => facility.has(m) && !hasValue(latest[m]));
}

/** Level 3 home measures without a value (empty, Not sure, Didn't test), in measure order; [] while levels are unknown. */
export function openLeanMeasures({ uses, profilesReady, measures, latest }: Facts): string[] {
  if (!profilesReady || !uses) return [];
  const facility = facilitySet(measures);
  const open = uses.filter((u) => u.level === 3 && isHome(u.measure, facility, latest) && !hasValue(latest[u.measure])).map((u) => u.measure);
  return inMeasureOrder(open, measures);
}

/** The home measures with a value (never the profile's age and gender), in measure order: "The card only knows…". */
export function knownHomeMeasures({ measures, latest }: Pick<SportVerdictInput, 'measures' | 'latest'>): string[] {
  const facility = facilitySet(measures);
  const known = Object.values(latest).filter((v) => hasValue(v) && isHome(v.measure, facility, latest)).map((v) => v.measure);
  return inMeasureOrder(known, measures);
}

/** What keeps a sport without a score: the required home and timed-event measures without a value, in measure order. */
export function missingRequired({ requires, measures, latest }: Pick<SportVerdictInput, 'requires' | 'measures' | 'latest'>): { home: string[]; facility: string[] } {
  const facility = facilitySet(measures);
  const missing = inMeasureOrder(requires.filter((m) => !hasValue(latest[m])), measures);
  return {
    home: missing.filter((m) => isHome(m, facility, latest)),
    facility: missing.filter((m) => facility.has(m)),
  };
}

function caseOf(input: SportVerdictInput): VerdictCase {
  if (input.score === null) return 'noScore';
  if (input.rank === null) return 'notRanked';
  const strong = STRONG_TIERS.includes(input.tier);
  if (!input.played) return strong ? 'notPlayedStrong' : 'notPlayedLower';
  if (input.rank === 1) return 'top';
  return strong ? 'strong' : 'lower';
}

/** The verdict for one sport and the current athlete. */
export function sportVerdict(input: SportVerdictInput, t: Translate = defaultsOnly): SportVerdict {
  const { name, played } = input;
  const p = pronounsFor(input.gender);
  const her = name ? p.possessive : say('your', t);
  const she = name ? p.subject : say('you', t);
  // "If she tries it", "If they try it", "If you try it".
  const tries = name && p.subject !== 'they' ? say('tries', t) : say('try', t);
  const sport = input.sport.toLocaleLowerCase();
  const lower = (m: string) => input.label(m).toLocaleLowerCase();
  const named = (key: keyof typeof TEXT, options: Record<string, unknown> = {}) =>
    (name ? say(key, t, { name, ...options }) : say(`${key}NoName` as keyof typeof TEXT, t, options));

  const combineDayPending = isCombineDayPending(input);
  const openLean = openLeanMeasures(input);
  const kase = caseOf(input);

  const playsTitle = named('playsTitle');
  let title: string;
  let text: string;
  switch (kase) {
    case 'top':
      title = playsTitle;
      text = combineDayPending ? `${say('top', t, { her })} ${say('topCombineDay', t)}` : say('top', t, { her });
      break;
    case 'strong':
      title = playsTitle;
      text = combineDayPending ? say('strongCombineDay', t) : say('strong', t, { her });
      break;
    case 'lower': {
      title = named('playsLowerTitle');
      const parts = [say('lower', t, { sport })];
      if (openLean.length > 0) {
        const known = knownHomeMeasures(input);
        const open = listText(openLean.map(lower), t);
        const isAre = say(openLean.length === 1 ? 'is' : 'are', t);
        parts.push(known.length > 0 && known.length <= FEW_KNOWN
          ? say('lowerKnown', t, { her, known: listText(known.map(lower), t), open, sport, isAre })
          : upperFirst(say('lowerOpen', t, { open, sport, isAre, her })));
      }
      parts.push(say('lowerEnd', t));
      text = parts.join(' ');
      break;
    }
    case 'notPlayedStrong':
      title = named('notPlayedTitle');
      text = say('notPlayedStrong', t, { she, tries, her });
      break;
    case 'notPlayedLower':
      title = named('notPlayedTitle');
      text = say('notPlayedLower', t, { she, tries, her });
      break;
    case 'notRanked':
      title = played ? playsTitle : say('notRankedTitle', t);
      text = say('notRanked', t, { her, sport });
      break;
    case 'noScore': {
      title = played ? playsTitle : say('notRankedTitle', t);
      const missing = missingRequired(input);
      if (input.requires.includes('age') && input.profileWarnings.includes('ageOutOfRange')) {
        text = named('noScoreAge', { sport });
      } else if (missing.home.length > 0) {
        text = named('noScoreFill', { sport, missing: listText(missing.home.map(lower), t) });
      } else if (missing.facility.length > 0) {
        text = named('noScoreCombineDay', { sport, missing: listText(missing.facility.map(lower), t) });
      } else {
        text = named('noScoreSome', { sport });
      }
      break;
    }
  }
  return { case: kase, played, title, text, combineDayPending, openLean };
}
