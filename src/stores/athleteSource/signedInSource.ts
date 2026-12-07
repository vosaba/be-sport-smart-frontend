// The 'signedIn' kind of AthleteSource: the selected athlete of the signed-in parent, from AthleteStore, with B4's
// ranked rows (results.rows, results.total) from the catalogue and the athlete's plays. 'ready' means the rows are
// in: while the catalogue loads (or retries) the source stays 'loading'.
import { useEffect, useMemo } from 'react';

import { saveError } from '../../api/errors';
import type { AthleteSource, SourceStatus, StampInput } from '../../domain/athlete';
import { toAthleteView } from '../../domain/athleteView';
import { now } from '../../domain/clock';
import { withRanking } from '../../domain/sports/ranking';
import { useAthleteStore } from '../AthleteStore';
import { useSportCatalog, useSportCatalogStore } from '../SportCatalogStore';

const EMPTY_LATEST = Object.freeze({}) as AthleteSource['latest'];

/** `active` is false when another kind is in use; the hook then starts no request. */
export function useSignedInSource(active: boolean): AthleteSource {
  const listStatus = useAthleteStore((s) => s.status);
  const remeasureAfterDays = useAthleteStore((s) => s.remeasureAfterDays);
  const athleteId = useAthleteStore((s) => s.selectedAthleteId);
  const athlete = useAthleteStore((s) => (s.selectedAthleteId ? s.athletes.find((a) => a.id === s.selectedAthleteId) : undefined));
  const values = useAthleteStore((s) => (s.selectedAthleteId ? s.values[s.selectedAthleteId] : undefined));
  const results = useAthleteStore((s) => (s.selectedAthleteId ? s.results[s.selectedAthleteId] : undefined));
  const { catalogue } = useSportCatalog(active);

  const plays = athlete?.plays;
  const resultsData = results?.data;
  const ranked = useMemo(
    () => (resultsData ? withRanking(resultsData, catalogue, plays ?? []) : null),
    [resultsData, catalogue, plays],
  );

  const valuesStatus = values?.status;
  const resultsStatus = results?.status;
  useEffect(() => {
    if (!active || !athleteId) return;
    const store = useAthleteStore.getState();
    if (valuesStatus === undefined) store.ensureValues(athleteId).catch(() => undefined);
    if (resultsStatus === undefined) store.ensureResults(athleteId).catch(() => undefined);
  }, [active, athleteId, valuesStatus, resultsStatus]);

  return useMemo<AthleteSource>(() => {
    let status: SourceStatus;
    if (listStatus === 'error' || values?.status === 'error' || results?.status === 'error') status = 'error';
    else if (listStatus !== 'ready') status = 'loading';
    else if (!athleteId) status = 'ready';
    else status = values?.status === 'ready' && results?.status === 'ready' && catalogue ? 'ready' : 'loading';

    const store = () => useAthleteStore.getState();
    return {
      kind: 'signedIn',
      status,
      athleteId,
      remeasureAfterDays,
      athlete: athlete ? toAthleteView(athlete, now()) : null,
      latest: values?.data ?? EMPTY_LATEST,
      results: ranked,
      readOnly: false,
      save: (stamps: StampInput[]) => (athleteId ? store().saveValues(athleteId, stamps) : Promise.reject(saveError('notFound'))),
      refresh: async () => {
        if (!useSportCatalogStore.getState().catalogue) useSportCatalogStore.getState().retryNow().catch(() => undefined);
        if (!athleteId) {
          await store().loadAthletes();
          return;
        }
        await store().refreshAthlete(athleteId);
      },
      loadHistory: () => (athleteId ? store().loadHistory(athleteId) : Promise.resolve([])),
    };
  }, [listStatus, remeasureAfterDays, athleteId, athlete, values, results, ranked, catalogue]);
}
