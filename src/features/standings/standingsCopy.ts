// The Standings page's words (G2-C3), static i18n `standings.*`. Pure: pages pass the static namespace's `t`
// (wrapped as a Translate); without it the English defaults below are used (the same words as public/locales/en).
// Copy from p05 A, the brand book's ranking table and the G2 scope; lines the designs didn't draw are marked
// "proposed" (README architect decision 13).
import type { Gender, LatestValue, ProfileWarning, RankedSportRow } from '../../domain/athlete';
import { pronounsFor } from '../../domain/pronouns';
import { defaultsOnly, type Translate } from '../../domain/translate';

/** "Mia’s standings"; "Your standings" for a guest card without a name. */
export function titleText(name: string | null, t: Translate = defaultsOnly): string {
  return name
    ? t('standings.title', { defaultValue: '{{name}}’s standings', name })
    : t('standings.titleNoName', { defaultValue: 'Your standings' });
}

/** "· 33 sports" beside the title (desktop). */
export function titleCountText(total: number, t: Translate = defaultsOnly): string {
  return t('standings.titleCount', { defaultValue: '· {{total}} sports', total });
}

export function subText(name: string | null, t: Translate = defaultsOnly): string {
  return name
    ? t('standings.sub', { defaultValue: 'Ranked from {{name}}’s card. A lower score is a closer match.', name })
    : t('standings.subNoName', { defaultValue: 'Ranked from your card. A lower score is a closer match.' });
}

/** Phone: "33 sports. Lower score, closer match." */
export function phoneSubText(total: number | null, t: Translate = defaultsOnly): string {
  return total === null
    ? t('standings.phoneSubNoTotal', { defaultValue: 'Lower score, closer match.' })
    : t('standings.phoneSub', { defaultValue: '{{total}} sports. Lower score, closer match.', total });
}

/** The table's caption and the phone list's name (visually hidden). */
export function captionText(name: string | null, total: number, t: Translate = defaultsOnly): string {
  return name
    ? t('standings.caption', { defaultValue: 'All {{total}} sports ranked for {{name}}. A lower score is a closer match.', total, name })
    : t('standings.captionNoName', { defaultValue: 'All {{total}} sports ranked for you. A lower score is a closer match.', total });
}

// ---------- the sharpness ruler ----------

export const rulerLabel = (t: Translate = defaultsOnly) => t('standings.ruler.label', { defaultValue: 'Ranking sharpness' });

/** Legend under the desktop ruler; "sharper after Combine Day" only while a timed-event box has no value. */
export function rulerLegend(homeMax: number, facilityOpen: boolean, t: Translate = defaultsOnly): [string, string] {
  return [
    t('standings.ruler.home', { defaultValue: 'home boxes: up to {{homeMax}}', homeMax }),
    facilityOpen ? t('standings.ruler.combineDay', { defaultValue: 'sharper after Combine Day' }) : '',
  ];
}

/** The ruler's accessible name (p05 A); the Combine Day clause only while a timed-event box is open. */
export function rulerAria(value: number, homeMax: number, facilityOpen: boolean, t: Translate = defaultsOnly): string {
  return facilityOpen
    ? t('standings.ruler.aria', {
      defaultValue: 'Ranking sharpness {{value}} out of 100. Home boxes add up to {{homeMax}}, Combine Day adds the rest.', value, homeMax,
    })
    : t('standings.ruler.ariaHomeOnly', { defaultValue: 'Ranking sharpness {{value}} out of 100. Home boxes add up to {{homeMax}}.', value, homeMax });
}

/** Phone: the slim ruler's label, "Sharpness · sharper after Combine Day". */
export function phoneRulerLabel(facilityOpen: boolean, t: Translate = defaultsOnly): string {
  return facilityOpen
    ? t('standings.ruler.phoneCombineDay', { defaultValue: 'Sharpness · sharper after Combine Day' })
    : t('standings.ruler.phone', { defaultValue: 'Sharpness' });
}

/**
 * The low-sharpness note, shown while a home box is open (no value, no notation): "Built from 4 boxes. With five home
 * boxes still open the order below the top few is loose; it settles as the card fills." `open` is a word from one
 * to twelve (G3-C1's numberWord, passed in as `openWord`).
 */
export function lowSharpnessText(filled: number, open: number, openWord: string, t: Translate = defaultsOnly): string {
  const built = filled === 1
    ? t('standings.note.builtOne', { defaultValue: 'Built from 1 box.' })
    : t('standings.note.built', { defaultValue: 'Built from {{filled}} boxes.', filled });
  const rest = open === 1
    ? t('standings.note.openOne', { defaultValue: 'With {{open}} home box still open the order below the top few is loose; it settles as the card fills.', open: openWord })
    : t('standings.note.open', { defaultValue: 'With {{open}} home boxes still open the order below the top few is loose; it settles as the card fills.', open: openWord });
  return `${built} ${rest}`;
}

// ---------- filters ----------

export function highlightChipText(name: string | null, t: Translate = defaultsOnly): string {
  return name
    ? t('standings.filters.highlight', { defaultValue: 'Highlight {{name}}’s sports', name })
    : t('standings.filters.highlightNoName', { defaultValue: 'Highlight your sports' });
}

export const positionsChipText = (t: Translate = defaultsOnly) => t('standings.filters.positions', { defaultValue: 'Show positions' });
export const filtersName = (t: Translate = defaultsOnly) => t('standings.filters.name', { defaultValue: 'Filters' });

/** One sport in the highlight line: the row, with the played position when there is one. */
export interface MarkedSport {
  sport: string;
  rank: number | null;
  /** The played position, with its place among the sport's positions. */
  position?: { name: string; ordinal: string | null; of: number };
}

/** How many sports the highlight line names. */
export const HIGHLIGHT_LINE_MAX = 5;

function markedItem(m: MarkedSport, total: number, t: Translate): string {
  const sport = m.rank === null
    ? t('standings.highlight.itemUnranked', { defaultValue: '{{sport}}, not ranked yet', sport: m.sport })
    : t('standings.highlight.item', { defaultValue: '{{sport}}, No. {{rank}} of {{total}}', sport: m.sport, rank: m.rank, total });
  if (!m.position) return sport;
  const position = m.position.ordinal === null
    ? t('standings.highlight.positionUnranked', { defaultValue: '{{position}}', position: m.position.name })
    : t('standings.highlight.position', {
      defaultValue: '{{position}}, {{ordinal}} of {{of}} positions', position: m.position.name, ordinal: m.position.ordinal, of: m.position.of,
    });
  return t('standings.highlight.withPosition', { defaultValue: '{{sport}} ({{position}})', sport, position });
}

/**
 * Under the chips while "Highlight" is on: "Mia’s sports are marked: Volleyball, No. 1 of 33. More sports are added in
 * her profile." (up to five sports, each with its rank; a played position in brackets, proposed). Null without plays.
 */
export function highlightLineText(name: string | null, gender: Gender | null, marked: MarkedSport[], total: number, t: Translate = defaultsOnly): string | null {
  if (marked.length === 0) return null;
  const her = pronounsFor(gender).possessive;
  const list = marked.slice(0, HIGHLIGHT_LINE_MAX).map((m) => markedItem(m, total, t)).join('; ');
  return name
    ? t('standings.highlight.line', { defaultValue: '{{name}}’s sports are marked: {{list}}. More sports are added in {{her}} profile.', name, list, her })
    : t('standings.highlight.lineNoName', { defaultValue: 'Your sports are marked: {{list}}. More sports are added in the profile.', list });
}

/** With no plays: the first sentence, and the second (a link to G4's editor for signed-in parents). */
export function noPlaysText(name: string | null, gender: Gender | null, t: Translate = defaultsOnly): { lead: string; add: string } {
  const p = pronounsFor(gender);
  return {
    lead: name
      ? t('standings.highlight.noPlays', { defaultValue: '{{name}}’s profile has no sports yet.', name })
      : t('standings.highlight.noPlaysNoName', { defaultValue: 'The profile has no sports yet.' }),
    add: t('standings.highlight.noPlaysAdd', { defaultValue: 'Add the ones {{she}} plays in {{her}} profile.', she: p.subject, her: p.possessive }),
  };
}

// ---------- rows ----------

export const columnText = (t: Translate = defaultsOnly) => ({
  rank: t('standings.columns.rank', { defaultValue: 'No.' }),
  sport: t('standings.columns.sport', { defaultValue: 'Sport' }),
  countsMost: t('standings.columns.countsMost', { defaultValue: 'What counts most' }),
  recommendation: t('standings.columns.recommendation', { defaultValue: 'Recommendation' }),
  score: t('standings.columns.score', { defaultValue: 'Score' }),
  open: t('standings.columns.open', { defaultValue: 'Open' }),
});

export const playsText = (t: Translate = defaultsOnly) => t('standings.plays', { defaultValue: 'Plays' });

export const scoreText = (score: number | null): string => (score === null ? '—' : score.toFixed(2));

/** The group toggle: "6 positions". */
export const positionsCountText = (n: number, t: Translate = defaultsOnly) => t('standings.positions', { defaultValue: '{{n}} positions', n });

/** A position's place: "{ordinal} of {n} positions" (the ordinal is drawn bold, so it comes apart). */
export function positionPlaceText(n: number, t: Translate = defaultsOnly): string {
  return t('standings.positionPlace', { defaultValue: 'of {{n}} positions', n });
}

/** The "Not Recommended" chip's kind tooltip (brand book, with the athlete's name for "you"). */
export function notRecommendedTip(name: string | null, t: Translate = defaultsOnly): string {
  return name
    ? t('standings.notRecommendedTip', { defaultValue: 'Suits {{name}} less right now. Bodies change; check again next season.', name })
    : t('standings.notRecommendedTipNoName', { defaultValue: 'Suits you less right now. Bodies change; check again next season.' });
}

export interface NeedsInput {
  /** B4's requiresFor(key). */
  requires: readonly string[];
  latest: Record<string, LatestValue>;
  profileWarnings: readonly ProfileWarning[];
  /** Lower-case short label ("height", "throw speed"). */
  label: (measure: string) => string;
  /** True for a timed event measured at Combine Day (B2's atFacility). */
  atFacility: (measure: string) => boolean;
}

const hasValue = (v: LatestValue | undefined): boolean => !!v && v.value !== null && v.value !== '';

/** "a", "a and b". */
function both(items: string[], t: Translate): string {
  return items.length < 2 ? items.join('') : t('standings.needs.and', { defaultValue: '{{a}} and {{b}}', a: items[0], b: items[1] });
}

/**
 * What an Unknown row's "What counts most" says: "Needs height and weight", "Needs throw speed (Combine Day)" (brand
 * book), up to two missing required measures; "Age is past the formulas’ range" (proposed) when the sport requires age
 * and B2 evaluated without it. Null when nothing is known to be missing (the cell then shows "—").
 */
export function needsText({ requires, latest, profileWarnings, label, atFacility }: NeedsInput, t: Translate = defaultsOnly): string | null {
  if (requires.includes('age') && profileWarnings.includes('ageOutOfRange')) {
    return t('standings.needs.ageOutOfRange', { defaultValue: 'Age is past the formulas’ range' });
  }
  const missing = requires.filter((m) => !hasValue(latest[m])).slice(0, 2).map((m) => (atFacility(m)
    ? t('standings.needs.combineDay', { defaultValue: '{{measure}} (Combine Day)', measure: label(m) })
    : label(m)));
  if (missing.length === 0) return null;
  return t('standings.needs.text', { defaultValue: 'Needs {{list}}', list: both(missing, t) });
}

/** "Height · Wing span": a ranked row's two measured boxes (decision 17: the server never names age or gender). */
export function countsMostText(measures: readonly string[], label: (measure: string) => string): string {
  return measures.length === 0 ? '—' : measures.map(label).join(' · ');
}

// ---------- states ----------

export function stateText(name: string | null, gender: Gender | null, t: Translate = defaultsOnly) {
  const p = pronounsFor(gender);
  return {
    loading: t('standings.state.loading', { defaultValue: 'Loading the standings…' }),
    failedTitle: t('standings.state.failedTitle', { defaultValue: 'Couldn’t load the standings' }),
    failedText: t('standings.state.failedText', { defaultValue: 'Check the connection and try again.' }),
    retry: t('standings.state.retry', { defaultValue: 'Try again' }),
    toast: t('standings.state.toast', { defaultValue: 'Couldn’t update the standings.' }),
    toastRetry: t('standings.state.toastRetry', { defaultValue: 'Retry' }),
    // README decision 15: every result is the same, so nothing is ranked.
    notRankedTitle: name
      ? t('standings.state.notRanked', { defaultValue: 'Fill a few more boxes to see {{name}}’s standings.', name })
      : t('standings.state.notRankedNoName', { defaultValue: 'Fill a few more boxes to see the standings.' }),
    notRankedText: t('standings.state.notRankedText', {
      defaultValue: 'Every sport comes out the same on {{her}} card so far, so there is no order yet.', her: name ? p.possessive : 'your',
    }),
    // No sport has a score at all.
    noScoresTitle: name
      ? t('standings.state.noScores', { defaultValue: 'Fill a few boxes on {{name}}’s scorecard to rank {{her}} sports.', name, her: p.possessive })
      : t('standings.state.noScoresNoName', { defaultValue: 'Fill a few boxes on your scorecard to rank your sports.' }),
    toScorecard: name
      ? t('standings.state.toScorecard', { defaultValue: 'Open {{name}}’s scorecard', name })
      : t('standings.state.toScorecardNoName', { defaultValue: 'Open the scorecard' }),
  };
}

/** The rows a highlight line names: played sports in rank order (Unknown rows last), with the played position. */
export function markedSports(
  rows: readonly RankedSportRow[],
  sportName: (key: string) => string,
  positionName: (key: string) => string,
  ordinal: (n: number) => string,
): MarkedSport[] {
  return rows.filter((r) => r.played || r.positions.some((p) => p.played)).map((r) => {
    const p = r.positions.find((x) => x.played);
    return {
      sport: sportName(r.key),
      rank: r.rank,
      ...(p ? { position: { name: positionName(p.key), ordinal: p.rankInGroup === null ? null : ordinal(p.rankInGroup), of: p.groupSize } } : {}),
    };
  });
}
