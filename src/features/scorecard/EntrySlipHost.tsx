import { THEME_ID, ThemeProvider } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useCallback, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';

import { BottomSheet } from '../../components/vh';
import { DynamicNamespace, StaticNamespace } from '../../constants/LocalizationConstants';
import { isProfileMeasure } from '../../domain/measures';
import { useMeasureHelpers } from '../../hooks/useMeasureHelpers';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { useCurrentAthlete } from '../../stores/athleteSource';
import { vhTheme } from '../../theme/vh/vhTheme';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';
import { PHONE_QUERY } from '../shell/useShell';

import { boxValueText } from './copy';
import { EntrySlip } from './EntrySlip';
import { closeEntrySlip, type OpenSlip, stampSlipPath, useEntrySlipStore } from './entrySlipStore';
import { FacilitySlip } from './FacilitySlip';
import { howToFor } from './howTo';
import { slipName } from './slipCopy';
import type { SlipLayout } from './SlipFrame';
import type { Translate } from './translate';
import { useScorecardData } from './useScorecardData';

import './entrySlip.css';

const scopedTheme = { [THEME_ID]: vhTheme };

/**
 * Draws the open entry slip (G1-C5), wherever it was opened from. Mounted once in AppShell.
 * - On /scorecard at 600 px and wider: the tray under the card (the page's tray slot).
 * - Elsewhere, and on phones: B3a's bottom sheet (on desktop centred, at most 720 px wide; README decision 11).
 * It closes the slip (resolving `{ saved: false }`) when the page changes, for a read-only source, for an athlete
 * other than the current one, and for a measure that can't be stamped here.
 */
export function EntrySlipHost() {
  const open = useEntrySlipStore((s) => s.open);
  return open ? <OpenEntrySlip slip={open} /> : null;
}

function OpenEntrySlip({ slip }: { slip: OpenSlip }) {
  const source = useCurrentAthlete();
  const { pathname } = useLocation();
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const traySlot = useEntrySlipStore((s) => s.traySlot);
  const { t: ts, i18n } = useStaticTranslation();
  const t: Translate = useCallback((key, options) => ts(key, options ?? {}) as string, [ts]);
  const { model, status, label } = useScorecardData(source);
  const { measure: measureOf } = useMeasureHelpers();

  const box = model.boxesByMeasure[slip.measure];
  const ready = status === 'ready' || (status !== 'loading' && source.status !== 'loading');
  const otherAthlete = source.athleteId !== slip.athleteId;
  // A slip for an athlete other than the one on screen never shows (wrong-child safety). G1-C6 adds the toast line.
  const refused = source.readOnly || (otherAthlete && (source.athleteId !== null || source.status !== 'loading'))
    || (ready && (!box || isProfileMeasure(slip.measure) || box.readOnly));

  const close = useCallback((restoreFocus = true) => closeEntrySlip({ saved: false }, { id: slip.id, restoreFocus }), [slip.id]);

  // The slip belongs to the page it opened on: a page change closes it.
  useEffect(() => {
    if (slip.path === null) stampSlipPath(slip.id, pathname);
    else if (slip.path !== pathname) close(false);
  }, [slip.id, slip.path, pathname, close]);

  useEffect(() => {
    if (refused) close(!otherAthlete);
  }, [refused, otherAthlete, close]);

  const howTo = useMemo(() => howToFor(slip.measure, label(slip.measure), t, {
    staticLookup: (key) => (i18n.exists(key, { ns: StaticNamespace }) ? i18n.t(key, { ns: StaticNamespace, returnObjects: true }) : undefined),
    runtime: (key) => {
      if (!i18n.exists(key, { ns: DynamicNamespace })) return null;
      const v = i18n.t(key, { ns: DynamicNamespace });
      return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
    },
  }), [slip.measure, label, t, i18n]);

  const measure = measureOf(slip.measure);
  if (refused || otherAthlete || !ready || !box || !measure) return null;

  const layout: SlipLayout = traySlot && !phone ? 'tray' : phone ? 'phone' : 'sheet';
  const measureLabel = label(slip.measure);
  const onClose = () => close(true);

  const content = box.atFacility ? (
    <FacilitySlip key={slip.id} slip={slip} athlete={source.athlete} label={measureLabel} points={box.points} combineDay={model.combineDay}
      coachValue={box.state === 'coach' ? boxValueText(box, t) : null} layout={layout} t={t} onClose={onClose} />
  ) : (
    <EntrySlip key={slip.id} slip={slip} source={source} measure={measure} label={measureLabel} points={box.points}
      topMover={model.topMovers.includes(slip.measure)} howTo={howTo} layout={layout} t={t} onClose={onClose} />
  );

  if (layout === 'tray' && traySlot) {
    return createPortal(<ThemeProvider theme={scopedTheme}>{content}</ThemeProvider>, traySlot);
  }
  return (
    <ThemeProvider theme={scopedTheme}>
      <BottomSheet open bare onClose={onClose} title={slipName(source.athlete, measureLabel, t)}
        paperClassName={layout === 'phone' ? 'es-paper es-paper--phone' : 'es-paper es-paper--desk'}>
        <VhThemeProvider className="es-scope">{content}</VhThemeProvider>
      </BottomSheet>
    </ThemeProvider>
  );
}
