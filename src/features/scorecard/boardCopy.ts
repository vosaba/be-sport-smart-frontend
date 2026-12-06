// The scoreboard's words (G1-C4), shared by the desktop band, the phone strip and the page. Static i18n `scorecard.*`.
import type { Translate } from './translate';

/** Why the band has no tiles. */
export type BoardState = 'ranked' | 'notRanked' | 'empty' | 'failed';

export const scoreText = (score: number | null): string => (score === null ? '—' : score.toFixed(2));

/** The scorecard's title: "Mia’s tryout scorecard" ("Your tryout scorecard" for a guest card without a name). */
export function scorecardTitle(name: string | null, t: Translate): string {
  return name
    ? t('scorecard.page.title', { defaultValue: '{{name}}’s tryout scorecard', name })
    : t('scorecard.page.titleNoName', { defaultValue: 'Your tryout scorecard' });
}

/** The ruler's legend and label, shared by the band and the phone strip. */
export function sharpnessLegend(homeMax: number, t: Translate): [string, string] {
  return [
    t('scorecard.board.legendHome', { defaultValue: 'home boxes: up to {{homeMax}}', homeMax }),
    t('scorecard.board.legendRest', { defaultValue: 'Combine Day adds the rest' }),
  ];
}

export function sharpnessAria(label: string, value: number, homeMax: number, t: Translate): string {
  return t('scorecard.board.sharpnessAria', {
    defaultValue: '{{label}} {{value}} out of 100. Home boxes add up to {{homeMax}}, Combine Day adds the rest.', label, value, homeMax,
  });
}

/** The band's words without tiles (proposed copy for "not ranked yet" and "failed", README decision 13). */
export function boardEmptyText(board: BoardState, name: string | null, t: Translate): string {
  if (board === 'notRanked') {
    return name
      ? t('scorecard.board.notRanked', { defaultValue: 'Fill a few more boxes to see {{name}}’s standings.', name })
      : t('scorecard.board.notRankedNoName', { defaultValue: 'Fill a few more boxes to see the standings.' });
  }
  if (board === 'failed') return t('scorecard.board.failed', { defaultValue: 'Couldn’t work out the standings just now.' });
  return t('scorecard.board.empty', { defaultValue: 'Stamp a few boxes and the top 5 appears here.' });
}
