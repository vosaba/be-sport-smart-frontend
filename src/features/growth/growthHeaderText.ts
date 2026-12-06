// The Growth page's title and "From … latest height and weight" line (G3-C3), as plain functions.
import { shortDate, shortDateYear } from '../../domain/dates';
import type { GrowthData } from '../../domain/growthData';
import { pronounsFor } from '../../domain/pronouns';

import type { GrowthText } from './growthCopy';

export type GrowthLayout = 'desktop' | 'tablet' | 'phone';

/** "Ava’s growth" ("Your athlete’s growth" for a guest card without a name). */
export function growthTitle(data: GrowthData, text: GrowthText): string {
  return data.subject.name ? text('title', { name: data.subject.name }) : text('titleNoName');
}

/**
 * "From her latest height and weight · 5 Sep 2026" (phone: "· 5 Sep"), plus "· one height so far" with one height.
 * The date is the later of the latest height's and weight's (C1's basedOn). Without a weight or a height the line
 * names what it is from (proposed copy).
 */
export function growthSub(data: GrowthData, text: GrowthText, short: boolean): string {
  const possessive = pronounsFor(data.subject.gender).possessive;
  const hasHeight = data.heights.length > 0;
  const hasWeight = !!data.latestWeight;
  if (!data.basedOn) return text('subNone');
  const date = short ? shortDate(data.basedOn) : shortDateYear(data.basedOn);
  const key = hasHeight && hasWeight ? 'subBoth' : hasHeight ? 'subHeight' : 'subWeight';
  const line = text(key, { possessive, date });
  return data.state.kind === 'oneHeight' ? `${line} · ${text('oneHeightSoFar')}` : line;
}
