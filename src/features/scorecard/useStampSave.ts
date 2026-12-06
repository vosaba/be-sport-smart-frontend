// Saving a stamp from the slip (G1-C5). Saves only through the current source's save() (01-base B3b.5): signed in,
// SaveAthleteValues then a fresh EvaluateAthlete; guest, the device card (G6); the shared link opens no slip. This
// hook never calls the API itself.
//
// G1-C6: the "Right child?" check runs in EntrySlip before this is called. A signed-in save that fails for a reason
// worth waiting out (offline, server, rate limited, signed out) is kept on this device by pendingStampsStore and the
// slip closes; `invalid` (and notFound, readOnly) stay in the slip with their text. Guests never queue: their stamps
// already live on the device, so a failure stays in the slip as "Couldn’t save. Try again.".
import { useCallback, useState } from 'react';

import { isSaveError, saveError } from '../../api/errors';
import type { AthleteSource, SaveError, StampInput } from '../../domain/athlete';

import { closeEntrySlip, markSaved, markSaveFailed, markSaving, useEntrySlipStore } from './entrySlipStore';
import { flushPendingStamps, forgetStamp, queueStamp, usePendingStampsStore } from './pendingStampsStore';
import { saveErrorText } from './slipValue';
import type { Translate } from './translate';

export interface StampSave {
  saving: boolean;
  /** The refused save in words; null when there is none. */
  error: string | null;
  /** The last refusal as the source gave it. */
  failure: SaveError | null;
  /**
   * Saves one stamp for the slip `slipId`; true when it saved, or was kept on this device (the slip is then closed
   * with `{ saved: true }`, or `{ saved: false, queued: true }`).
   */
  save: (stamp: StampInput, slipId: number) => Promise<boolean>;
  clearError: () => void;
}

export function useStampSave(source: AthleteSource, t: Translate): StampSave {
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<{ error: SaveError; text: string } | null>(null);

  const save = useCallback(async (stamp: StampInput, slipId: number): Promise<boolean> => {
    const athleteId = source.athleteId;
    if (!athleteId) return false;
    const before = useEntrySlipStore.getState().saveBar;
    const base = { latest: source.latest, results: source.results };
    setSaving(true);
    setFailure(null);
    markSaving(athleteId);
    try {
      const outcome = await source.save([stamp]);
      markSaved({ athleteId, latest: outcome.latest, results: outcome.results, base });
      if (source.kind === 'signedIn') {
        // An older kept stamp of this box and day must not overwrite this one; and the line works again, so send
        // whatever else is waiting.
        forgetStamp(athleteId, stamp);
        if (usePendingStampsStore.getState().items.length) void flushPendingStamps();
      }
      closeEntrySlip({ saved: true }, { id: slipId });
      return true;
    } catch (e: unknown) {
      const error = isSaveError(e) ? e : saveError('server');
      markSaveFailed(athleteId, before);
      if (source.kind === 'signedIn' && queueStamp(athleteId, stamp, error)) {
        closeEntrySlip({ saved: false, queued: true }, { id: slipId });
        return true;
      }
      setFailure({ error, text: saveErrorText(error, stamp.measure, t) });
      return false;
    } finally {
      setSaving(false);
    }
  }, [source, t]);

  const clearError = useCallback(() => setFailure(null), []);
  return { saving, error: failure?.text ?? null, failure: failure?.error ?? null, save, clearError };
}
