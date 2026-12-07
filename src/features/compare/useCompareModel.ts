// The tale of the tape's data (G2-C5), from what the Standings page already holds (useStandingsData: the current athlete
// through useCurrentAthlete(), the measure list, B4's catalogue with C2's profiles), plus G5's Combine Day status (a stub
// until G5-C8) and G1's box model for each measure's state. Read only: Compare never writes.
import { useMemo } from 'react';

import type { RankedSportRow } from '../../domain/athlete';
import { now } from '../../domain/clock';
import { type TapeModel, tapeModel } from '../../domain/compare';
import { compareSentences, type SentenceItem } from '../../domain/compareSentences';
import { useSportName } from '../../hooks/useSportName';
import { useCombineDayStatus } from '../combine-day/combineDayStatus';
import { boxValueText } from '../scorecard/copy';
import { buildScorecard, type ScorecardModel } from '../scorecard/model';
import { usePendingStampsFor } from '../scorecard/pendingStampsStore';
import { useT } from '../sport/useSportDetail';
import type { StandingsData } from '../standings/useStandingsData';

import { inSentenceText } from './compareCopy';

/** One column of the table. */
export interface TapeColumn {
  slug: string;
  key: string;
  /** "Volleyball". */
  name: string;
  /** B4's row; null until the results are in. */
  row: RankedSportRow | null;
  /** Its levels came from C2's profile. */
  profiled: boolean;
}

export interface CompareModel {
  columns: TapeColumn[];
  /** G1's box model: each measure's state on the card. */
  card: ScorecardModel;
  /** Rows by difference; null while profiles aren't ready (nothing is worked out from missing levels). */
  tape: TapeModel | null;
  /** The card's sentences, long (desktop) and short (phone); [] while profiles aren't ready. */
  sentences: SentenceItem[];
  shortSentences: SentenceItem[];
  /** Picked sports the server couldn't profile (their bars are empty). */
  unprofiled: string[];
}

export function useCompareModel(data: StandingsData, slugs: readonly string[]): CompareModel {
  const t = useT();
  const { sportName } = useSportName();
  const { source, rows, latest, measures, profilesReady, athlete } = data;

  const stubStatus = useCombineDayStatus(source.athleteId);
  const queued = usePendingStampsFor(source.kind === 'signedIn' ? source.athleteId : null);
  const card = useMemo(() => buildScorecard({
    measures, latest, athlete: source.athlete, results: source.results, combineDayStatus: stubStatus, pending: queued, today: now(),
  }), [measures, latest, source.athlete, source.results, stubStatus, queued]);

  const columns = useMemo<TapeColumn[]>(() => slugs.flatMap((slug) => {
    const entry = data.bySlug(slug);
    if (!entry) return [];
    const key = entry.sport.key;
    return [{ slug, key, name: sportName(key), row: rows.find((r) => r.key === key) ?? null, profiled: data.usesFor(key) !== null }];
  }), [slugs, data, rows, sportName]);

  const order = useMemo(() => measures.map((m) => m.name), [measures]);
  const tape = useMemo(() => (profilesReady
    ? tapeModel(columns.map((c) => ({ key: c.key, uses: data.usesFor(c.key) })), order)
    : null), [profilesReady, columns, data, order]);

  const { sentences, shortSentences } = useMemo(() => {
    if (!tape) return { sentences: [], shortSentences: [] };
    const atFacility = new Set(measures.filter((m) => m.atFacility).map((m) => m.name));
    const base = {
      sports: columns.map((c) => ({ name: c.name })),
      tape,
      atFacility: (m: string) => atFacility.has(m),
      order,
      nameOf: (m: string) => data.label(m).toLocaleLowerCase(),
      inSentence: (m: string) => inSentenceText(m, data.label(m).toLocaleLowerCase(), t),
      valueText: (m: string) => {
        const box = card.boxesByMeasure[m];
        return box ? boxValueText(box, t) : null;
      },
      phase: card.combineDay.phase,
      athleteName: athlete?.name ?? null,
      t,
    };
    return { sentences: compareSentences(base), shortSentences: compareSentences({ ...base, short: true }) };
  }, [tape, columns, measures, order, data, card, athlete, t]);

  const unprofiled = useMemo(() => (profilesReady ? columns.filter((c) => !c.profiled).map((c) => c.name) : []), [profilesReady, columns]);

  return { columns, card, tape, sentences, shortSentences, unprofiled };
}
