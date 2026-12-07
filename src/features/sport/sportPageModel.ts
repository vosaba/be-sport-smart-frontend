// The public sport page's pure parts (G2-C6): the intro sentence. No React, no store.
import type { Translate } from '../../domain/translate';

import { groupIntroText, spText } from './sportPageCopy';

export interface IntroInput {
  /** "Football". */
  sport: string;
  /** The runtime `sports.<key>.description`, trimmed; '' when there is none. */
  description: string;
  /** The positions' short names, in catalogue order. */
  positions: readonly string[];
  t: Translate;
}

/**
 * The sentence under the name: the written description when there is one (a dynamic group description wins over the
 * generated line), else for a group "On Be Sport Smart, Football is ranked by position: A, B and C.", else a plain line.
 */
export function sportPageIntro({ sport, description, positions, t }: IntroInput): { text: string; own: boolean } {
  if (description !== '') return { text: description, own: true };
  if (positions.length > 0) return { text: groupIntroText(sport, positions, t), own: false };
  return { text: spText('plainIntro', t, { sport }), own: false };
}
