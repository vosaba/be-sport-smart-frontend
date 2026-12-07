import Button from '@mui/material/Button';
import { useEffect, useState } from 'react';

import { VhIcon } from '../../components/vh';
import { now } from '../../domain/clock';
import { useOfflineBannerShown } from '../../stores/ConnectionStore';

import { type SaveBarState, useSaveBarState } from './entrySlipStore';
import { flushPendingStamps, type QueueKind, usePendingQueueState, usePendingStampCount } from './pendingStampsStore';
import { keptText, savedAgo, saveBarText } from './slipCopy';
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
  /** For tests and the demo: the state to draw instead of the stores'. */
  state?: SaveBarState | null;
  /** "Retry" on the offline and server bars; default: flush the stamps kept on this device. */
  onRetry?: () => void;
  /** "Sign in" on the signed-out bar (the page opens the sign-in page). Without it the button is not drawn. */
  onSignIn?: () => void;
  /** A guest's card (G6-C3): "Kept on this device · {count} boxes" with "Clear card", in place of the resting and saved bars. */
  guest?: { count: number; onClear: () => void };
}

/**
 * The bar's state from both stores: saving (a save, or a flush of kept stamps); kept (stamps of this athlete waiting
 * on the device, worded by why the last try failed); saved; resting.
 */
function useSaveBar(athleteId: string | null): SaveBarState | null {
  const stored = useSaveBarState(athleteId);
  const count = usePendingStampCount(athleteId ?? '');
  const { kind, flushing } = usePendingQueueState();
  if (!athleteId) return stored;
  if (stored?.status === 'saving') return stored;
  if (count > 0 && flushing) return { athleteId, status: 'saving' };
  if (count > 0) return { athleteId, status: 'kept', kind: kind ?? 'offline', count };
  return stored;
}

const KEPT_ICON: Record<QueueKind, Parameters<typeof VhIcon>[0]['name']> = {
  offline: 'offline', server: 'offline', rateLimited: 'clock', unauthorized: 'lock',
};

/**
 * The save bar under the card: resting "Stamps save to {Name}’s card by themselves." (C4); "Saving to {Name}’s card…";
 * "Saved to {Name}’s card · a moment ago" + "Stamps save by themselves." (desktop). G1-C6, stamps kept on this device:
 * offline and server error with Retry, rate limited (saves by itself), signed out with Sign in; a red bar,
 * `role="alert"`.
 */
export function SaveBar({ name, athleteId, t, phone = false, state, onRetry, onSignIn, guest }: SaveBarProps) {
  const derived = useSaveBar(athleteId);
  const bar = state === undefined ? derived : state;
  const nowMs = useNow(bar?.status === 'saved');
  const bannerShown = useOfflineBannerShown();

  if (guest && bar?.status !== 'saving') {
    return (
      <div className="sc-savebar sc-savebar--dev" role="status">
        <VhIcon name="saved" />
        <span><b>{t('guest.scorecard.kept')}</b> · {t('guest.scorecard.keptBoxes', { count: guest.count })}</span>
        <span className="sc-savebar__sp" />
        <button type="button" className="sc-lkbtn" onClick={guest.onClear}>{t('guest.scorecard.clear')}</button>
      </div>
    );
  }

  if (bar?.status === 'kept') {
    const { lead, rest } = keptText(bar.kind, bar.count, t, bannerShown);
    const retry = onRetry ?? (() => { void flushPendingStamps(); });
    return (
      <div className={`sc-savebar sc-savebar--off sc-savebar--${bar.kind}`} role="alert">
        <VhIcon name={KEPT_ICON[bar.kind]} />
        <span className="sc-savebar__msg"><b>{lead}</b> {rest}</span>
        <span className="sc-savebar__sp" />
        {(bar.kind === 'offline' || bar.kind === 'server') && (
          <Button size="small" className="sc-savebar__btn" startIcon={<VhIcon name="reschedule" />} onClick={retry}>
            {saveBarText('retry', t)}
          </Button>
        )}
        {bar.kind === 'unauthorized' && onSignIn && (
          <Button size="small" className="sc-savebar__btn" startIcon={<VhIcon name="user" />} onClick={onSignIn}>
            {saveBarText('signIn', t)}
          </Button>
        )}
      </div>
    );
  }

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
