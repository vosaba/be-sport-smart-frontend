// The 'guest' kind of AthleteSource (G6-C3, 01-base B3b item 5): the card on this device plus the stateless
// evaluation, behind useCurrentAthlete(), so the Scorecard, the entry slip, Standings and Growth work for a guest
// without a branch. It never calls the server's athlete commands.
import { useCallback, useEffect, useMemo } from 'react';

import { saveError } from '../../api/errors';
import {
  type AthleteSource, DEFAULT_REMEASURE_AFTER_DAYS, type SaveOutcome, type SourceStatus, type StampInput,
} from '../../domain/athlete';
import { now } from '../../domain/clock';
import { isoDate } from '../../domain/dates';
import { withRanking } from '../../domain/sports/ranking';
import { type GuestCard, GUEST_ATHLETE_ID, readGuestCard, useGuestCardStore } from '../../stores/GuestCardStore';
import { useMeasuresStore } from '../../stores/MeasuresStore';
import { useSportCatalog, useSportCatalogStore } from '../../stores/SportCatalogStore';

import {
  guestAgeOutOfRange, guestAthleteView, guestLatest, guestMeasureValues, guestSharpness,
} from './guestCard';
import { toGuestResults, useGuestEvaluationStore, valuesKey } from './guestEvaluation';

const NO_MEASURES: never[] = [];

/** The card's fields, as one object that changes only when the card does (the store's actions are stable). */
function useCard(): GuestCard {
  const name = useGuestCardStore((s) => s.name);
  const birthYear = useGuestCardStore((s) => s.birthYear);
  const birthMonth = useGuestCardStore((s) => s.birthMonth);
  const gender = useGuestCardStore((s) => s.gender);
  const values = useGuestCardStore((s) => s.values);
  const welcomeSeen = useGuestCardStore((s) => s.welcomeSeen);
  const importedAthleteId = useGuestCardStore((s) => s.importedAthleteId);
  const createdAt = useGuestCardStore((s) => s.createdAt);
  const updatedAt = useGuestCardStore((s) => s.updatedAt);
  return useMemo<GuestCard>(
    () => ({ version: 1, name, birthYear, birthMonth, gender, values, welcomeSeen, importedAthleteId, createdAt, updatedAt }),
    [name, birthYear, birthMonth, gender, values, welcomeSeen, importedAthleteId, createdAt, updatedAt],
  );
}

/**
 * `active` is false when another kind is in use (a signed-in parent, the shared link): the hook then starts no
 * request. Status: 'loading' until the measure list, the catalogue and a first answer are in; 'error' when the
 * latest evaluation failed (the last good answer stays in `results`).
 */
export function useGuestSource(active = true): AthleteSource {
  const card = useCard();
  const measures = useMeasuresStore((s) => s.measures);
  const measuresStatus = useMeasuresStore((s) => s.status);
  const { catalogue } = useSportCatalog(active);
  const evalStatus = useGuestEvaluationStore((s) => s.status);
  const evalKey = useGuestEvaluationStore((s) => s.key);
  const data = useGuestEvaluationStore((s) => s.data);

  const measuresReady = measuresStatus === 'ready';
  useEffect(() => {
    if (active && measuresStatus === 'idle') useMeasuresStore.getState().ensureLoaded().catch(() => undefined);
  }, [active, measuresStatus]);

  // Age moves with the calendar, so a new day is a new set of values.
  const today = isoDate(now());
  const list = measuresReady ? measures : NO_MEASURES;
  const values = useMemo(() => guestMeasureValues(card, now(), list), [card, list, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = valuesKey(values);

  useEffect(() => {
    if (!active || !measuresReady) return;
    useGuestEvaluationStore.getState().run(values).catch(() => undefined);
  }, [active, measuresReady, key]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(async () => {
    if (useMeasuresStore.getState().status === 'error') await useMeasuresStore.getState().retry().catch(() => undefined);
    if (!useSportCatalogStore.getState().catalogue) useSportCatalogStore.getState().retryNow().catch(() => undefined);
    const current = useMeasuresStore.getState().measures;
    await useGuestEvaluationStore.getState().run(guestMeasureValues(readGuestCard(), now(), current), { force: true }).catch(() => undefined);
  }, []);

  return useMemo<AthleteSource>(() => {
    const day = now();
    const failed = evalStatus === 'error' && evalKey === key;
    let status: SourceStatus;
    if (measuresStatus === 'error' || failed) status = 'error';
    else status = measuresReady && catalogue && data ? 'ready' : 'loading';

    // The last good answer stays while the next one is worked out (or failed); before the first, there are none.
    const results = measuresReady && data
      ? withRanking(toGuestResults(data, guestSharpness(card, measures), guestAgeOutOfRange(card, day, measures)), catalogue)
      : null;

    return {
      kind: 'guest',
      status,
      athleteId: GUEST_ATHLETE_ID,
      remeasureAfterDays: DEFAULT_REMEASURE_AFTER_DAYS,
      athlete: guestAthleteView(card, day),
      latest: guestLatest(card, day),
      results,
      readOnly: false,
      save: saveToCard,
      refresh,
      loadHistory: () => Promise.resolve([]),
    };
  }, [card, measures, measuresReady, measuresStatus, catalogue, data, evalStatus, evalKey, key, refresh]);
}

/**
 * Writes the stamps to the card (the device), then evaluates the new card and resolves with the new latest values and
 * results. A stamp is on the device whatever the evaluation does: when only the evaluation fails, the save still
 * resolves, with the last good results, and the page offers "Try again" for the standings.
 */
async function saveToCard(stamps: StampInput[]): Promise<SaveOutcome> {
  if (stamps.length === 0) throw saveError('invalid');
  useGuestCardStore.getState().applyStamps(stamps);
  const card = readGuestCard();
  const day = now();
  const measures = useMeasuresStore.getState().status === 'ready'
    ? useMeasuresStore.getState().measures
    : await useMeasuresStore.getState().ensureLoaded().catch(() => []);
  const catalogue = useSportCatalogStore.getState().catalogue;
  const sharpness = guestSharpness(card, measures);
  const outOfRange = guestAgeOutOfRange(card, day, measures);

  let data = useGuestEvaluationStore.getState().data;
  try {
    data = await useGuestEvaluationStore.getState().run(guestMeasureValues(card, day, measures));
  } catch {
    // Kept on the device; the standings keep their last answer.
  }
  return { latest: guestLatest(card, day), results: withRanking(toGuestResults(data, sharpness, outOfRange), catalogue) };
}
