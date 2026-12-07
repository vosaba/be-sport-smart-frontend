// useGrowth (G3-C1): the current athlete's growth, view-ready. Reads only useCurrentAthlete() (01-base B3b item 5):
// the athlete, latest values, the three metrics and the re-measure interval from the source, the dated heights from
// its loadHistory() (signed-in: GetAthleteValues with history; guest: [] and the latest height is the one point).
// After a save the source refreshes its latest values; the hook then reloads the history.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { HistoryRow } from '../../domain/athlete';
import { now } from '../../domain/clock';
import { isoDate } from '../../domain/dates';
import { buildGrowthData, type GrowthData } from '../../domain/growthData';
import { useCurrentAthlete } from '../../stores/athleteSource';
import { toGuestGrowth } from '../guest/guestGrowth';

export type GrowthStatus = 'loading' | 'ready' | 'error';

export type UseGrowth = {
  /** Undefined until the first load; on an error the last data for this athlete stays. */
  data: GrowthData | undefined;
  status: GrowthStatus;
  /** Refreshes the source (its latest values and metrics) and loads the history again. */
  retry: () => void;
};

type History = { athleteId: string | null; rows: readonly HistoryRow[]; status: GrowthStatus };

export function useGrowth(): UseGrowth {
  const source = useCurrentAthlete();
  const { athleteId, athlete, latest, results, kind, loadHistory, refresh, remeasureAfterDays } = source;
  const [history, setHistory] = useState<History>({ athleteId: null, rows: [], status: 'loading' });
  const [reload, setReload] = useState(0);
  // The source rebuilds its functions whenever any of its data changes; the history follows the athlete and its
  // latest values only, so the newest loadHistory is read through a ref.
  const loadHistoryRef = useRef(loadHistory);
  loadHistoryRef.current = loadHistory;

  // History for this athlete, again whenever the source's latest values change (a save, a refresh) or on retry.
  // A late answer for an athlete that is no longer current is dropped, so another athlete's heights never show.
  useEffect(() => {
    let current = true;
    setHistory((h) => (h.athleteId === athleteId ? { ...h, status: h.status === 'error' ? 'loading' : h.status } : { athleteId, rows: [], status: 'loading' }));
    loadHistoryRef.current().then(
      (rows) => { if (current) setHistory({ athleteId, rows, status: 'ready' }); },
      () => { if (current) setHistory((h) => ({ athleteId, rows: h.athleteId === athleteId ? h.rows : [], status: 'error' })); },
    );
    return () => { current = false; };
  }, [athleteId, latest, reload]);

  const today = isoDate(now());
  const sameAthlete = history.athleteId === athleteId;
  const historyLoaded = sameAthlete && (history.status === 'ready' || (history.status === 'error' && history.rows.length > 0));
  const metrics = results?.metrics;

  const built = useMemo(() => {
    if (!historyLoaded || source.status !== 'ready') return undefined;
    const built = buildGrowthData({
      athleteId,
      athlete,
      latest,
      metrics,
      history: history.rows,
      // "Time to measure again" is for signed-in parents only; G6 owns the guest's copy.
      remeasureAfterDays: kind === 'signedIn' ? remeasureAfterDays : null,
      today,
    });
    // A guest sees one real number and three samples (G6-C3).
    return built && kind === 'guest' ? toGuestGrowth(built) : built ?? undefined;
  }, [historyLoaded, source.status, athleteId, athlete, latest, metrics, history.rows, kind, remeasureAfterDays, today]);

  // The last good data for this athlete, kept through an error.
  const last = useRef<{ athleteId: string | null; data: GrowthData } | null>(null);
  if (built) last.current = { athleteId, data: built };
  const kept = last.current && last.current.athleteId === athleteId ? last.current.data : undefined;

  const failed = source.status === 'error' || (sameAthlete && history.status === 'error');
  const status: GrowthStatus = failed ? 'error' : built ? 'ready' : 'loading';

  const retry = useCallback(() => {
    refresh().catch(() => undefined).finally(() => setReload((n) => n + 1));
  }, [refresh]);

  return { data: built ?? kept, status, retry };
}
