// Shared-sport hints (G4-C6; README decision 5; 01-base cross-group contracts): the one place where the family
// shows through. Two athletes "share" a sport when it is in both their own top 5s; the hint says so and never who
// is ahead: nothing here returns a rank or a score. Pure, no React, no catalogue: callers pass useFamilyResults()'s
// `athletes` (family order, the current athlete included) and `resultsById` (B4's ranked rows per athlete).
//
// - Top n = B4's topSports(rows, n): ranked rows with rank ≤ n under competition ranks, so a tie at No. n keeps every
//   tied row; Unknown rows (no score) never count; nothing when the athlete isn't ranked (decision 15).
// - Band 3 when the sport is in both top 3s, band 5 when it is in both top 5s otherwise.
// - Athletes without results (or without rows yet) are skipped.
import type { RankedSportRow } from '../athlete';
import { topSports } from '../sports/ranking';

export type HintBand = 3 | 5;

/** What the functions read per athlete: B4's ranked rows (AthleteResults has them). */
export type HintResults = Readonly<Record<string, { rows: readonly RankedSportRow[] } | null | undefined>>;

/** One Family card: a pair in family order, the band, and the sports to name (catalogue row keys, a's rank order). */
export interface SharedSportHint {
  athleteIds: [string, string];
  band: HintBand;
  /** Band 3: one or two sports both have in their top 3. Band 5: the first sport both have in their top 5. */
  sports: string[];
}

/** One other athlete who has the sport in their top 5 too (G2's "In Mia's top 3 too."). */
export interface SharedWithEntry<A extends { id: string } = { id: string }> {
  athleteId: string;
  athlete: A;
  band: HintBand;
}

/** At most this many Family cards (01-base: "three cards max"). */
export const MAX_HINT_CARDS = 3;
/** At most this many sports named on one card (README decision 5: "two sports at most"). */
export const MAX_HINT_SPORTS = 2;

/** An athlete's top 3 and top 5 as key sets (top 5 also as keys in rank order); null without ranked rows. */
interface Tops {
  top3: Set<string>;
  top5: string[];
  top5Set: Set<string>;
}

function topsOf(results: HintResults, athleteId: string): Tops | null {
  const rows = results[athleteId]?.rows;
  if (!rows || rows.length === 0) return null;
  const top5 = topSports([...rows], 5).map((r) => r.key);
  if (top5.length === 0) return null;
  return { top3: new Set(topSports([...rows], 3).map((r) => r.key)), top5, top5Set: new Set(top5) };
}

const bandOf = (a: Tops, b: Tops, key: string): HintBand => (a.top3.has(key) && b.top3.has(key) ? 3 : 5);

/**
 * The Family cards (at most three): per pair (a, b) in family order, band 3 with up to two band-3 sports in a's rank
 * order when there are any, else band 5 with the first shared sport (a's rank order). No shared sport → no card.
 * Band-3 cards first, then family order (an added rule: ten athletes could make 45 pairs).
 */
export function sharedSportHints(athletes: readonly { id: string }[], results: HintResults): SharedSportHint[] {
  const tops = athletes.map((a) => ({ id: a.id, tops: topsOf(results, a.id) }));
  const cards: SharedSportHint[] = [];
  for (let i = 0; i < tops.length; i++) {
    const a = tops[i];
    if (!a.tops) continue;
    for (let j = i + 1; j < tops.length; j++) {
      const b = tops[j];
      if (!b.tops || b.id === a.id) continue;
      const shared = a.tops.top5.filter((key) => b.tops!.top5Set.has(key));
      if (shared.length === 0) continue;
      const band3 = shared.filter((key) => bandOf(a.tops!, b.tops!, key) === 3);
      cards.push(band3.length > 0
        ? { athleteIds: [a.id, b.id], band: 3, sports: band3.slice(0, MAX_HINT_SPORTS) }
        : { athleteIds: [a.id, b.id], band: 5, sports: [shared[0]] });
    }
  }
  // A stable sort keeps family (pair) order within each band.
  return cards.sort((x, y) => x.band - y.band).slice(0, MAX_HINT_CARDS);
}

/**
 * The same rule for one sport (G2's sport detail line): the other athletes, in family order, who have `sportKey` in
 * their top 5, each with the band. Empty when the sport is not in this athlete's own top 5 (or with one athlete).
 */
export function sharedWith<A extends { id: string }>(
  athleteId: string, sportKey: string, athletes: readonly A[], results: HintResults,
): SharedWithEntry<A>[] {
  const mine = topsOf(results, athleteId);
  if (!mine || !mine.top5Set.has(sportKey)) return [];
  const out: SharedWithEntry<A>[] = [];
  for (const other of athletes) {
    if (other.id === athleteId) continue;
    const theirs = topsOf(results, other.id);
    if (!theirs || !theirs.top5Set.has(sportKey)) continue;
    out.push({ athleteId: other.id, athlete: other, band: bandOf(mine, theirs, sportKey) });
  }
  return out;
}
