import Button from '@mui/material/Button';
import { useCallback, useEffect, useState } from 'react';

import { ToastCard, VhIcon } from '../../components/vh';
import { now } from '../../domain/clock';
import { isoDate } from '../../domain/dates';
import { HEIGHT_MEASURE, WEIGHT_MEASURE } from '../../domain/growth';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { useCurrentAthlete } from '../../stores/athleteSource';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';
import { openAccountPrompt } from '../guest/accountPrompt';
import { openWelcomeSheet } from '../guest/welcomeStore';
import { openEntrySlip } from '../scorecard/entrySlipStore';

import { useGrowthText } from './growthCopy';
import { GrowthSkeleton } from './GrowthSkeleton';
import { GrowthView } from './GrowthView';
import { useGrowth } from './useGrowth';
import { useGrowthLayout } from './useGrowthLayout';

import './growth.css';

/**
 * `/growth` (G3-C3): the current athlete's growth, as Growth C ("Road to 18") draws it. Follows the athlete tab; reads
 * the athlete only through useCurrentAthlete() and its growth only through useGrowth(). "Add today’s height" opens
 * G1's entry slip for today's local date; after a save the source refreshes and the page redraws. A guest (G6-C3) sees
 * the real projected height and three samples, and is asked who the card is for until it has a birth month and year.
 */
export function GrowthPage() {
  const source = useCurrentAthlete();
  const unknownGuest = source.kind === 'guest' && source.athlete?.birthYear === undefined;
  if (unknownGuest) return <VhThemeProvider className="gr-page"><GuestWho /></VhThemeProvider>;
  return (
    <VhThemeProvider className="gr-page">
      <GrowthBody />
    </VhThemeProvider>
  );
}

/** A guest card with no birth month and year yet: every growth number needs them. */
function GuestWho() {
  const { t } = useStaticTranslation();
  return (
    <div className="gr-pad">
      <div className="gr-problem gu-who" data-testid="growth-guest-who">
        <h1>{t('guest.growth.whoTitle')}</h1>
        <p>{t('guest.growth.whoText')}</p>
        <Button variant="contained" color="gold" startIcon={<VhIcon name="user" />} onClick={openWelcomeSheet}>{t('guest.growth.whoAction')}</Button>
      </div>
    </div>
  );
}

/** "Keep this number": the one real number is lost with the device; a free account keeps it. */
function KeepNumber({ name }: { name: string | null }) {
  const { t } = useStaticTranslation();
  return (
    <div className="gu-keep" data-testid="growth-guest-keep">
      <VhIcon name="saved" size={26} />
      <div>
        <b>{t('guest.growth.keepTitle')}</b>
        <p>{name ? t('guest.growth.keepText', { name }) : t('guest.growth.keepTextNoName')}</p>
      </div>
      <Button variant="contained" color="gold" onClick={() => openAccountPrompt('growth')}>{t('guest.growth.keepAction')}</Button>
    </div>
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
  const guest = source.kind === 'guest';
  return (
    <>
      {/* A guest's BMI is a sample, so there is no "Add weight" here: weight stays a box on the scorecard. */}
      <GrowthView data={data} layout={layout} onAddHeight={editable ? addHeight : undefined} onAddWeight={editable && !guest ? addWeight : undefined} />
      {guest && <div className={layout === 'phone' ? 'gu-keepwrap gu-keepwrap--phone' : 'gu-keepwrap'}><KeepNumber name={data.subject.name} /></div>}
      {toast && status === 'error' && (
        <div className={layout === 'phone' ? 'gr-toast gr-toast--phone' : 'gr-toast'}>
          <ToastCard kind="err" title={text('loadFailed')} closeLabel={text('dismiss')} onClose={() => setToast(false)}
            text={<Button size="small" className="gr-toast__retry" onClick={retry}>{text('retry')}</Button>} />
        </div>
      )}
    </>
  );
}
