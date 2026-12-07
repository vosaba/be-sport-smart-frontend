// Compare, "Tale of the tape" (G2-C5; p07 B): the pure parts. Which sports are picked (the address and its limits) and
// the rows of the table: for every measure the level each picked sport leans on it, sorted by how much they differ.
// No React, no store. Levels come from C2's sport profiles (`SportUse`); a measure a sport doesn't use is level 0.
import type { SportUse } from './sports/catalogue';

/** At most three sports can be put side by side. */
export const MAX_PICKS = 3;
/** At least two make a comparison. */
export const MIN_PICKS = 2;

/** The slugs in `?compare=a,b,c`: trimmed, empty ones and repeats dropped, in address order. */
export function slugsInAddress(search: string): string[] {
  const value = new URLSearchParams(search).get('compare');
  if (!value) return [];
  const seen = new Set<string>();
  for (const part of value.split(',')) {
    const slug = part.trim();
    if (slug) seen.add(slug);
  }
  return [...seen];
}

/**
 * The picks the address stands for: slugs of sports only (a position slug, an unknown one or a repeat is ignored), at
 * most three, in address order. `isSport` answers for a slug once the catalogue is loaded.
 */
export function validPicks(slugs: readonly string[], isSport: (slug: string) => boolean): string[] {
  return slugs.filter((slug) => isSport(slug)).slice(0, MAX_PICKS);
}

/** How much a sport leans on a measure: 0 not used, 1 a little, 2 some, 3 a lot. */
export type Level = 0 | 1 | 2 | 3;

export interface TapeSport {
  key: string;
  /** What it uses (C2); null when the server couldn't profile it. */
  uses: readonly SportUse[] | null;
}

export interface TapeRow {
  measure: string;
  /** One level per picked sport, in pick order. */
  levels: Level[];
  /** Highest level minus lowest. */
  spread: number;
  /** Per sport: this bar is at the row's maximum and the sports differ (drawn gold). */
  gold: boolean[];
}

export interface TapeModel {
  /** "Where they differ": by spread (largest first), then measure order. */
  differ: TapeRow[];
  /** "Where they agree": used by all, with equal levels, in measure order. */
  agree: TapeRow[];
  /** No picked sport uses them ("None of the three uses: …"), in measure order. */
  unused: string[];
}

/**
 * The table's rows. `measures` is the measure list in measure order (profile measures included); a measure some sport
 * uses that the list doesn't know goes last, by name.
 */
export function tapeModel(sports: readonly TapeSport[], measures: readonly string[]): TapeModel {
  const known = new Set(measures);
  const extra = new Set<string>();
  for (const sport of sports) for (const use of sport.uses ?? []) if (!known.has(use.measure)) extra.add(use.measure);
  const order = [...measures, ...[...extra].sort()];

  const levelOf = (sport: TapeSport, measure: string): Level => (sport.uses?.find((u) => u.measure === measure)?.level ?? 0) as Level;
  const differ: TapeRow[] = [];
  const agree: TapeRow[] = [];
  const unused: string[] = [];
  for (const measure of order) {
    const levels = sports.map((s) => levelOf(s, measure));
    const max = Math.max(...levels);
    const min = Math.min(...levels);
    if (max === 0) {
      unused.push(measure);
      continue;
    }
    const spread = max - min;
    const row: TapeRow = { measure, levels, spread, gold: levels.map((l) => spread > 0 && l === max) };
    (spread > 0 ? differ : agree).push(row);
  }
  // Array.sort is stable: equal spreads keep measure order.
  differ.sort((a, b) => b.spread - a.spread);
  return { differ, agree, unused };
}
