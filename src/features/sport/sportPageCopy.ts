// The public sport page's words (G2-C6), static i18n `sportPage.*`. Pure: pages pass the static namespace's `t`
// (wrapped as a Translate); without it the English defaults below are used (the same words as public/locales/en; a
// test keeps the two the same). Lines the scope gives are used as written; the rest are marked "proposed".
import { listText } from '../../domain/sportVerdict';
import { defaultsOnly, type Translate } from '../../domain/translate';

const TEXT = {
  // The generated intro for groups without their own description (Football, Softball, Stunt Cheer).
  groupIntro: 'On Be Sport Smart, {{sport}} is ranked by position: {{positions}}.',
  // proposed: a standalone sport whose description isn't written yet
  plainIntro: 'On Be Sport Smart, {{sport}} is ranked from the measures it asks for.',
  // proposed: the label above the name, in the place the sport detail puts the rank
  kicker: 'Sport',
  usesHeading: 'What {{sport}} asks for',
  howTo: 'How to measure',
  howToLabel: 'How to measure {{measure}}',
  coach: 'Measured by a coach at Combine Day',
  positions: 'Positions',
  start: 'Start a free scorecard',
  open: 'Open in standings',
  // proposed: the line before the button
  startText: 'Measure at home, see how {{sport}} fits.',
  openText: 'See where {{sport}} ranks on the scorecard.',
  failed: 'Couldn’t load this sport page.',
  failedTitle: 'This sport page didn’t load',
  failedText: 'Check the connection and try again.',
  retry: 'Try again',
  documentTitle: '{{sport}} · {{brand}}',
} as const;

export type SportPageTextKey = keyof typeof TEXT;

/** The English defaults (`sportPage.*` in public/locales/en). */
export const SPORT_PAGE_TEXT: Readonly<Record<SportPageTextKey, string>> = TEXT;

export const spText = (key: SportPageTextKey, t: Translate = defaultsOnly, options: Record<string, unknown> = {}): string =>
  t(`sportPage.${key}`, { defaultValue: TEXT[key], ...options });

/** The group's generated intro: "On Be Sport Smart, Football is ranked by position: A, B and C." */
export const groupIntroText = (sport: string, positions: readonly string[], t: Translate = defaultsOnly): string =>
  spText('groupIntro', t, { sport, positions: listText(positions, t) });
