import { useEffect, useState } from 'react';

import { VhIcon } from '../../components/vh';
import { now } from '../../domain/clock';

import { type SaveBarState, useSaveBarState } from './entrySlipStore';
import { savedAgo, saveBarText } from './slipCopy';
import type { Translate } from './translate';

/** Re-renders every 30 s while a saved time is shown, so "a moment ago" moves on. */
function useNow(active: boolean): number {
  const [ms, setMs] = useState(() => now().getTime());
  useEffect(() => {
    if (!active) return undefined;
    setMs(now().getTime());
    const timer = setInterval(() => setMs(now().getTime()), 30_000);
    return () => clearInterval(timer);
  }, [active]);
  return ms;
}

export interface SaveBarProps {
  name: string | null;
  athleteId: string | null;
  t: Translate;
  /** Phones leave out "Stamps save by themselves." */
  phone?: boolean;
  /** For tests and the demo: the state to draw instead of the store's. */
  state?: SaveBarState | null;
}

/**
 * The save bar under the card: resting "Stamps save to {Name}’s card by themselves." (C4); "Saving to {Name}’s card…";
 * "Saved to {Name}’s card · a moment ago" + "Stamps save by themselves." (desktop). C6 adds the error bars.
 */
export function SaveBar({ name, athleteId, t, phone = false, state }: SaveBarProps) {
  const stored = useSaveBarState(athleteId);
  const bar = state === undefined ? stored : state;
  const nowMs = useNow(bar?.status === 'saved');

  if (bar?.status === 'saving') {
    return (
      <div className="sc-savebar sc-savebar--saving" role="status">
        <VhIcon name="clock" />
        <span>{name ? saveBarText('saving', t, { name }) : saveBarText('savingNoName', t)}</span>
      </div>
    );
  }
  if (bar?.status === 'saved') {
    return (
      <div className="sc-savebar sc-savebar--saved" role="status">
        <VhIcon name="saved" />
        <span><b>{name ? saveBarText('saved', t, { name }) : saveBarText('savedNoName', t)}</b> · {savedAgo(bar.at, nowMs, t)}</span>
        {!phone && <><span className="sc-savebar__sp" /><span className="sc-savebar__muted">{saveBarText('byThemselves', t)}</span></>}
      </div>
    );
  }
  return (
    <div className="sc-savebar" role="status">
      <VhIcon name="saved" />
      <span>
        {name
          ? t('scorecard.save.resting', { defaultValue: 'Stamps save to {{name}}’s card by themselves.', name })
          : t('scorecard.save.restingNoName', { defaultValue: 'Stamps save to the card by themselves.' })}
      </span>
    </div>
  );
}
