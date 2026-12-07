import Button from '@mui/material/Button';
import { useLayoutEffect, useRef } from 'react';
import { Link as RouterLink } from 'react-router-dom';

import { Badge, type BadgeKind, Stamp, VhIcon } from '../../components/vh';
import type { AthleteView } from '../../domain/athlete';
import { routes } from '../../routes';

import { facilitySlipCopy } from './combineDayCopy';
import type { CombineDayPhaseInfo } from './combineDayPhase';
import { WhyLine } from './EntrySlip';
import type { OpenSlip } from './entrySlipStore';
import { slipText } from './slipCopy';
import { SlipFrame, type SlipLayout } from './SlipFrame';
import type { Translate } from './translate';

export interface FacilitySlipProps {
  slip: OpenSlip;
  athlete: AthleteView | null;
  label: string;
  points: number;
  /** Event T's Combine Day phase (C2's model). */
  combineDay: CombineDayPhaseInfo;
  /** The box's coach value as text ("11.8 sec"), shown read-only; null when there is none. */
  coachValue: string | null;
  layout: SlipLayout;
  t: Translate;
  onClose: () => void;
}

function badgeKind(info: CombineDayPhaseInfo, coach: boolean): BadgeKind {
  if (coach) return 'measured';
  return info.phase === 'none' || info.phase === 'results' ? 'facility' : 'booked';
}

/**
 * A timed-event box (shuttle run, throw, kick): measured by a coach at a Combine Day, never typed at home. Badge and
 * text by phase from C4's Combine Day copy table, "+{points} sharpness." and "Combine Day"; a coach value is shown
 * read-only (no input).
 */
export function FacilitySlip({ slip, athlete, label, points, combineDay, coachValue, layout, t, onClose }: FacilitySlipProps) {
  const copy = facilitySlipCopy(combineDay, label.toLowerCase(), t, coachValue);
  const goRef = useRef<HTMLAnchorElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    goRef.current?.focus({ preventScroll: layout === 'tray' });
    if (layout === 'tray') rootRef.current?.firstElementChild?.scrollIntoView?.({ block: 'nearest' });
  }, [layout]);

  return (
    <div ref={rootRef} className="es-wrap">
      <SlipFrame athlete={athlete} label={label} layout={layout} className="es--fac" measuredOn={slip.measuredOn} today={slip.today} t={t} onClose={onClose}
        badge={<Badge kind={badgeKind(combineDay, coachValue !== null)}>{copy.badge}</Badge>}>
        <div className="es-b es-fac">
          <div className="es-form">
            {coachValue !== null && (
              <div className="es-field">
                <span className="es-hint">{slipText('facilityCoach', t)}</span>
                <p className="es-coachv">{coachValue}<Stamp kind="coach" /></p>
              </div>
            )}
            <p>{copy.text}</p>
            <WhyLine points={points} topMover={false} t={t} />
          </div>
          <div className="es-aside">
            <Button component={RouterLink} to={routes.combineDay} ref={goRef} variant="contained" color="primary" className="es-fac__go" startIcon={<VhIcon name="ticket" />}>
              {slipText('combineDay', t)}
            </Button>
          </div>
        </div>
      </SlipFrame>
    </div>
  );
}
