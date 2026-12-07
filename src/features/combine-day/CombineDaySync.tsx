import { useEffect } from 'react';

import { useAthleteStore } from '../../stores/AthleteStore';
import { useCombineDayStore } from '../../stores/CombineDayStore';
import { COMBINE_DAY_KINDS, onNewNotifications } from '../notifications';

/**
 * Keeps the Combine Day requests on the signed-in parent (G5-C8): loads them when a parent session starts (once per
 * session), and loads them again when a Combine Day item arrives in the bell (G5-C4's onNewNotifications), so every
 * page that shows a status follows what staff did. "Results are in" also refreshes that athlete's values and
 * standings. Mounted once, next to AthleteSync.
 */
export function CombineDaySync() {
  const sessionKey = useAthleteStore((s) => s.sessionKey);

  useEffect(() => { useCombineDayStore.getState().ensureLoaded(sessionKey); }, [sessionKey]);

  useEffect(() => onNewNotifications((arrived) => {
    void useCombineDayStore.getState().load();
    for (const item of arrived) {
      if (item.kind === 'combineDayResultsIn' && item.athleteId) void useAthleteStore.getState().refreshAthlete(item.athleteId);
    }
    void useAthleteStore.getState().loadAthletes({ quiet: true });
  }, { kinds: COMBINE_DAY_KINDS }), []);

  return null;
}
