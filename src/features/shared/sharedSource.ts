// The 'shared' kind of AthleteSource (G6-C6, 01-base B3b item 5): the card behind a read-only link, behind
// useCurrentAthlete() (the page provides it with AthleteSourceProvider), so G1's Scorecard parts and G2's rows read it
// like any other source. It never calls an athlete command that needs a sign-in; `save()` always rejects 'readOnly'.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { type SharedCard, shareLinksApi, SHARED_ATHLETE_ID } from '../../api/shareLinks';
import {
  type AthleteResults, type AthleteSource, DEFAULT_REMEASURE_AFTER_DAYS, EMPTY_METRICS, type SaveError, type SourceStatus,
} from '../../domain/athlete';
import { withRanking } from '../../domain/sports/ranking';
import { isSaveError, toSaveError } from '../../api/errors';
import { readOnlySave } from '../../stores/athleteSource/readOnly';
import { useMeasuresStore } from '../../stores/MeasuresStore';
import { useSportCatalog } from '../../stores/SportCatalogStore';

/**
 * What the page shows for a code. `off` is a malformed, unknown or turned-off code (the server answers all three with
 * the same 404, so the page can't tell them apart either); `rateLimited` after too many opens in a minute.
 */
export type SharedLoad =
  | { state: 'loading' }
  | { state: 'ready'; card: SharedCard }
  | { state: 'off' }
  | { state: 'rateLimited'; retryAfterMs?: number }
  | { state: 'error'; error: SaveError };

/** The source for a loaded card. Pure; `catalogue` null while the catalogue is loading (status 'loading'). */
export function buildSharedSource(
  card: SharedCard,
  catalogue: Parameters<typeof withRanking>[1],
  refresh: () => Promise<void>,
  status: SourceStatus = 'ready',
): AthleteSource {
  const raw: AthleteResults = {
    sports: card.sports,
    metrics: { ...EMPTY_METRICS },
    sharpness: card.sharpness,
    profileWarnings: card.profileWarnings,
    rows: [],
    total: null,
  };
  const ranked = withRanking(raw, catalogue, card.athlete.plays);
  return {
    kind: 'shared',
    status: catalogue ? status : status === 'error' ? 'error' : 'loading',
    // The link carries no athlete id: nothing on the page can ask the server about "this athlete".
    athleteId: null,
    remeasureAfterDays: DEFAULT_REMEASURE_AFTER_DAYS,
    athlete: card.athlete,
    latest: card.latest,
    results: catalogue ? ranked : null,
    readOnly: true,
    save: readOnlySave,
    refresh,
    loadHistory: () => Promise.resolve([]),
  };
}

/**
 * Fetches the card for a code and hands the owner's measure list to the measure store the Scorecard reads (the list
 * for a signed-out visitor would leave out the `User` measures: the card would show boxes as missing). The store is
 * reset when the page goes away, so no other page inherits it.
 */
export function useSharedCard(code: string): { load: SharedLoad; reload: () => Promise<void> } {
  const [load, setLoad] = useState<SharedLoad>({ state: 'loading' });
  const run = useRef(0);
  const seeded = useRef(false);

  const fetchCard = useCallback(async (quiet: boolean) => {
    const id = ++run.current;
    if (!quiet) setLoad({ state: 'loading' });
    try {
      const card = await shareLinksApi.getShared(code);
      if (id !== run.current) return;
      useMeasuresStore.setState({ status: 'ready', measures: card.measures, error: null });
      seeded.current = true;
      setLoad({ state: 'ready', card });
    } catch (error) {
      if (id !== run.current) return;
      const e = isSaveError(error) ? error : toSaveError(error);
      if (e.kind === 'notFound') setLoad({ state: 'off' });
      else if (e.kind === 'rateLimited') setLoad({ state: 'rateLimited', retryAfterMs: e.retryAfterMs });
      // A refresh that failed after the card was drawn keeps the card.
      else setLoad((previous) => (quiet && previous.state === 'ready' ? previous : { state: 'error', error: e }));
    }
  }, [code]);

  useEffect(() => {
    void fetchCard(false);
    return () => { run.current += 1; };
  }, [fetchCard]);

  useEffect(() => () => {
    if (seeded.current) useMeasuresStore.getState().reset();
  }, []);

  const reload = useCallback(() => fetchCard(true), [fetchCard]);
  return { load, reload };
}

/** The shared source for a loaded card; loads the catalogue B4 ranks with. Null until the card is there. */
export function useSharedSource(load: SharedLoad, reload: () => Promise<void>): AthleteSource | null {
  const active = load.state === 'ready';
  const { catalogue, error } = useSportCatalog(active);
  const card = load.state === 'ready' ? load.card : null;
  const failed = catalogue === null && error !== null;
  return useMemo(
    () => (card ? buildSharedSource(card, catalogue, reload, failed ? 'error' : 'ready') : null),
    [card, catalogue, reload, failed],
  );
}

export { SHARED_ATHLETE_ID };
