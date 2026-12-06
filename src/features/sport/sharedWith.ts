// ┌────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
// │ ADAPTER (G2-C4). G4-C6 builds the rule in src/domain/hints (branch redesign/g4-c6, not on redesign/main yet).   │
// │ At merge this file becomes:  export { sharedWith, type SharedWithEntry } from '../../domain/hints';             │
// └────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
// The base contract (01-base "Cross-group contracts"; G4-C6): sharedWith(athleteId, sportKey, athletes, results) →
// the other athletes who have the sport in their top 5 too, each with the band: 3 when it is in both top 3s, else 5.
// Empty when the sport isn't in this athlete's own top 5. Top n = B4's topSports(rows, n) (competition ranks, so a
// tie at No. n keeps every tied row; Unknown rows never count; nothing while the athlete isn't ranked). Never a rank
// or a score of the other athlete.
import type { RankedSportRow } from '../../domain/athlete';
import { topSports } from '../../domain/sports/ranking';

export type HintBand = 3 | 5;

/** What the rule reads per athlete: B4's ranked rows (AthleteResults has them). */
export type HintResults = Readonly<Record<string, { rows: readonly RankedSportRow[] } | null | undefined>>;

export interface SharedWithEntry<A extends { id: string } = { id: string }> {
  athleteId: string;
  athlete: A;
  band: HintBand;
}

function topsOf(results: HintResults, athleteId: string): { top3: Set<string>; top5: Set<string> } | null {
  const rows = results[athleteId]?.rows;
  if (!rows || rows.length === 0) return null;
  const top5 = new Set(topSports([...rows], 5).map((r) => r.key));
  if (top5.size === 0) return null;
  return { top3: new Set(topSports([...rows], 3).map((r) => r.key)), top5 };
}

export function sharedWith<A extends { id: string }>(
  athleteId: string, sportKey: string, athletes: readonly A[], results: HintResults,
): SharedWithEntry<A>[] {
  const mine = topsOf(results, athleteId);
  if (!mine || !mine.top5.has(sportKey)) return [];
  const out: SharedWithEntry<A>[] = [];
  for (const other of athletes) {
    if (other.id === athleteId) continue;
    const theirs = topsOf(results, other.id);
    if (!theirs || !theirs.top5.has(sportKey)) continue;
    out.push({ athleteId: other.id, athlete: other, band: mine.top3.has(sportKey) && theirs.top3.has(sportKey) ? 3 : 5 });
  }
  return out;
}
