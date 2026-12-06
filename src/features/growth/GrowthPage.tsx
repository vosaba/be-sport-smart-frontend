import Button from '@mui/material/Button';
import { type ReactElement, useCallback, useEffect, useState } from 'react';

import { ToastCard } from '../../components/vh';
import { now } from '../../domain/clock';
import { isoDate } from '../../domain/dates';
import { HEIGHT_MEASURE, WEIGHT_MEASURE } from '../../domain/growth';
import { useCurrentAthlete } from '../../stores/athleteSource';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';
import { openEntrySlip } from '../scorecard/entrySlipStore';

import { useGrowthText } from './growthCopy';
import { GrowthSkeleton } from './GrowthSkeleton';
import { GrowthView } from './GrowthView';
import { useGrowth } from './useGrowth';
import { useGrowthLayout } from './useGrowthLayout';

import './growth.css';

export interface GrowthPageProps {
  /** What a source without an athlete shows (a guest before G6's card): G6 owns the guest's Growth. */
  noAthlete?: ReactElement;
}

/**
 * `/growth` (G3-C3): the current athlete's growth, as Growth C ("Road to 18") draws it. Follows the athlete tab; reads
 * the athlete only through useCurrentAthlete() and its growth only through useGrowth(). "Add today’s height" opens
 * G1's entry slip for today's local date; after a save the source refreshes and the page redraws.
 */
export function GrowthPage({ noAthlete }: GrowthPageProps) {
  const source = useCurrentAthlete();
  if (source.kind !== 'signedIn' && source.athlete === null && noAthlete) return noAthlete;
  return (
    <VhThemeProvider className="gr-page">
      <GrowthBody />
    </VhThemeProvider>
  );
}

function GrowthBody() {
  const source = useCurrentAthlete();
  const { data, status, retry } = useGrowth();
  const layout = useGrowthLayout();
  const { text } = useGrowthText();
  const { athleteId, readOnly } = source;

  const open = useCallback((measure: string) => {
    if (!athleteId || readOnly) return;
    // The parent's local date (01-base "Time"); B2 accepts it up to UTC today + 1 day.
    void openEntrySlip({ athleteId, measure, measuredOn: isoDate(now()) });
  }, [athleteId, readOnly]);
  const addHeight = useCallback(() => open(HEIGHT_MEASURE), [open]);
  const addWeight = useCallback(() => open(WEIGHT_MEASURE), [open]);

  // The error toast shows once per failure; ✕ hides it until the next one.
  const [toast, setToast] = useState(false);
  useEffect(() => { setToast(status === 'error'); }, [status]);

  if (!data) {
    if (status === 'error') {
      return (
        <div className={layout === 'phone' ? 'gr-phone' : 'gr-pad'}>
          <div className="gr-problem" role="alert">
            <p>{text('loadFailed')}</p>
            <Button variant="contained" color="gold" onClick={retry}>{text('retry')}</Button>
          </div>
        </div>
      );
    }
    return <GrowthSkeleton layout={layout} label={text('loading')} />;
  }

  const editable = !readOnly && !!athleteId;
  return (
    <>
      <GrowthView data={data} layout={layout} onAddHeight={editable ? addHeight : undefined} onAddWeight={editable ? addWeight : undefined} />
      {toast && status === 'error' && (
        <div className={layout === 'phone' ? 'gr-toast gr-toast--phone' : 'gr-toast'}>
          <ToastCard kind="err" title={text('loadFailed')} closeLabel={text('dismiss')} onClose={() => setToast(false)}
            text={<Button size="small" className="gr-toast__retry" onClick={retry}>{text('retry')}</Button>} />
        </div>
      )}
    </>
  );
}
