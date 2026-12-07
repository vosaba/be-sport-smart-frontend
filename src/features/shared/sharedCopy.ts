// The shared page's words (G6-C6), static i18n `shared.*`. Pure: pass the static `t` (wrapped as a Translate); without
// it the English defaults below are used (the same words as public/locales/en). Copy from p11 B; lines the design didn't
// draw are marked "proposed" (README architect decision 13). The page never says the child's name anywhere but its own
// text: not in the address, the tab title or telemetry.
import type { AthleteView } from '../../domain/athlete';
import { pronounsFor } from '../../domain/pronouns';
import { defaultsOnly, type Translate } from '../../domain/translate';

/** "his", "her" or "their", from the gender option. */
export const possessiveOf = (gender: AthleteView['gender']): string => pronounsFor(gender).possessive;

/** The bar's bold part: "Leo’s card". */
export const cardTitle = (name: string, t: Translate = defaultsOnly): string =>
  t('shared.bar.title', { defaultValue: '{{name}}’s card', name });

/** Desktop bar: "shared by his parent" (after "Leo’s card ·"). */
export const sharedBy = (gender: AthleteView['gender'], t: Translate = defaultsOnly): string =>
  t('shared.bar.by', { defaultValue: 'shared by {{possessive}} parent', possessive: possessiveOf(gender) });

/** Phone bar: "Leo’s card (shared)". */
export const phoneTitle = (name: string, t: Translate = defaultsOnly): string =>
  t('shared.bar.phoneTitle', { defaultValue: '{{name}}’s card (shared)', name });

/**
 * The sentence under the title: "14 · plays volleyball · setter. A read-only copy, shared by his parent." The sport
 * and position are the athlete's names for them (passed in); without plays the gender word stands in.
 */
export function introText(
  a: Pick<AthleteView, 'age' | 'gender'>, played: { sport: string; position: string | null } | null, t: Translate = defaultsOnly,
): string {
  const parts: string[] = [];
  if (a.age !== null) parts.push(String(a.age));
  if (played) {
    parts.push(t('shared.intro.plays', { defaultValue: 'plays {{sport}}', sport: played.sport.toLocaleLowerCase() }));
    if (played.position) parts.push(played.position.toLocaleLowerCase());
  } else if (a.gender) {
    parts.push(a.gender === 'Female' ? t('shared.intro.girl', { defaultValue: 'Girl' }) : t('shared.intro.boy', { defaultValue: 'Boy' }));
  }
  const rest = t('shared.intro.rest', { defaultValue: 'A read-only copy, shared by {{possessive}} parent.', possessive: possessiveOf(a.gender) });
  return parts.length > 0 ? `${parts.join(' · ')}. ${rest}` : rest;
}

/** The "Read only" pill in the bar. */
export const readOnlyText = (t: Translate = defaultsOnly): string => t('shared.readOnly', { defaultValue: 'Read only' });

export const homeLabel = (t: Translate = defaultsOnly): string => t('shared.home', { defaultValue: 'Be Sport Smart, home' });

/** The band's last card. */
export const restLabel = (t: Translate = defaultsOnly): [string, string] => [
  t('shared.board.restLabel', { defaultValue: '6 to 10' }),
  t('shared.board.restHint', { defaultValue: 'below' }),
];

/** The band's words when the card has values but no sport ranks first (decision 15). Proposed. */
export const notRankedText = (name: string, t: Translate = defaultsOnly): string =>
  t('shared.board.notRanked', { defaultValue: '{{name}}’s standings appear once a few more boxes are filled.', name });

export const standingsHeading = (t: Translate = defaultsOnly): string => t('shared.standings.rest', { defaultValue: 'Standings · 6 to 10' });
export const standingsAllHeading = (t: Translate = defaultsOnly): string => t('shared.standings.top', { defaultValue: 'Standings · top 10' });
export const standingsCaption = (name: string, t: Translate = defaultsOnly): string =>
  t('shared.standings.caption', { defaultValue: 'The top 10 sports ranked for {{name}}. A lower score is a closer match.', name });
export const positionsHeading = (sport: string, t: Translate = defaultsOnly): string =>
  t('shared.standings.positions', { defaultValue: '{{sport}} positions', sport });

/** "Leo plays setter: 1st of 6 positions for him." Null unless one position of a ranked sport is played. */
export function playsLine(
  name: string, gender: AthleteView['gender'], position: string, ordinal: string, size: number, t: Translate = defaultsOnly,
): string {
  return t('shared.standings.playsLine', {
    defaultValue: '{{name}} plays {{position}}: {{ordinal}} of {{size}} positions for {{object}}.',
    name, position: position.toLocaleLowerCase(), ordinal, size, object: pronounsFor(gender).object,
  });
}

/** The closing note; the "Private" sentence only when a value is private. */
export function askParent(hasPrivate: boolean, t: Translate = defaultsOnly): { lead: string; rest: string } {
  return {
    lead: t('shared.ask.lead', { defaultValue: 'Ask your parent to update your card.' }),
    rest: hasPrivate
      ? t('shared.ask.restPrivate', { defaultValue: 'Only they can stamp a box. A “Private” box means your parent chose not to share that value.' })
      : t('shared.ask.rest', { defaultValue: 'Only they can stamp a box.' }),
  };
}

export const tabsText = (t: Translate = defaultsOnly) => ({
  label: t('shared.tabs.label', { defaultValue: 'Standings and card' }),
  standings: t('shared.tabs.standings', { defaultValue: 'Standings' }),
  card: t('shared.tabs.card', { defaultValue: 'Card' }),
});

export type SharedProblem = 'off' | 'empty' | 'rateLimited' | 'error';

/** The full-page states (p11 B "Shared page: states"). `empty` and `error` are the only ones with a name or a button. */
export function problemText(kind: SharedProblem, name: string | null, t: Translate = defaultsOnly): { title: string; text: string; retry?: string } {
  switch (kind) {
    case 'off':
      return {
        title: t('shared.off.title', { defaultValue: 'This link is off.' }),
        text: t('shared.off.text', { defaultValue: 'Ask your parent for a new one.' }),
      };
    case 'empty':
      return {
        title: name
          ? t('shared.empty.title', { defaultValue: '{{name}}’s card is empty so far.', name })
          : t('shared.empty.titleNoName', { defaultValue: 'This card is empty so far.' }),
        text: t('shared.empty.text', { defaultValue: 'Ask your parent to fill it in.' }),
      };
    case 'rateLimited':
      return {
        title: t('shared.rate.title', { defaultValue: 'Too many tries.' }),
        text: t('shared.rate.text', { defaultValue: 'Wait a minute and open the link again.' }),
      };
    case 'error':
      return {
        title: t('shared.error.title', { defaultValue: 'Couldn’t load the card.' }),
        text: t('shared.error.text', { defaultValue: 'Check the connection and try again.' }),
        retry: t('shared.error.retry', { defaultValue: 'Retry' }),
      };
  }
}

export const loadingText = (t: Translate = defaultsOnly): string => t('shared.loading', { defaultValue: 'Loading the card' });
