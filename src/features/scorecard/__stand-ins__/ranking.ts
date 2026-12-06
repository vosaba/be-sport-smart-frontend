// ┌────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
// │ STAND-IN, NOT THE REAL MODULE. B4 builds `topSports` in src/domain/sports/ranking.ts (in parallel with G1-C2). │
// │ At merge: point src/features/scorecard/ranking.ts at '../../domain/sports/ranking' and delete this folder.   │
// └────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
// Same signature and behaviour as B4's helper: rows with rank ≤ n in rank order (a tie at No. n keeps every tied
// row; competition ranks 1, 2, 2, 4); [] when ranks are null (all results equal: README architect decision 15).
import type { RankedSportRow } from '../../../domain/athlete';

export function topSports(rows: RankedSportRow[], n: number): RankedSportRow[] {
  return rows
    .filter((row): row is RankedSportRow & { rank: number } => row.rank !== null && row.rank <= n)
    .sort((a, b) => a.rank - b.rank);
}
