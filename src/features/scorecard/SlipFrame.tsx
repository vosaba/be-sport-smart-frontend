import type { KeyboardEvent, ReactNode } from 'react';

import { AthleteAvatar, athleteColourStyle, VhIcon } from '../../components/vh';
import type { AthleteView } from '../../domain/athlete';
import { shortDateYear } from '../../domain/dates';

import { slipName, slipText } from './slipCopy';
import type { Translate } from './translate';

/** tray: under the card on /scorecard (desktop); sheet: B3a's bottom sheet, centred, off the Scorecard; phone: bottom sheet. */
export type SlipLayout = 'tray' | 'sheet' | 'phone';

export interface SlipFrameProps {
  athlete: AthleteView | null;
  /** The measure's label ("Height"). */
  label: string;
  layout: SlipLayout;
  /** The header's badge ("Home", or the facility phase). */
  badge: ReactNode;
  /** Shown as "For 5 Sep 2026" under the header when the slip's date is not today. */
  measuredOn: string;
  today: string;
  t: Translate;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}

/**
 * The slip's frame (design `eslip`): header in the athlete's colour with avatar, "{Name} · {Measure}", badge and ✕
 * (drawn 34 px, 44 × 44 hit area); `role="group"` named "Entry slip: {Name}, {Measure}"; Escape closes.
 */
export function SlipFrame({ athlete, label, layout, badge, measuredOn, today, t, onClose, className, children }: SlipFrameProps) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Keys from a dialog opened from the slip (portaled, so React bubbles them here) are the dialog's.
    if (e.key !== 'Escape' || e.defaultPrevented || !e.currentTarget.contains(e.target as Node)) return;
    e.preventDefault();
    e.stopPropagation();
    onClose();
  };
  const cls = ['es', `es--${layout}`, className].filter(Boolean).join(' ');
  const style = athlete ? athleteColourStyle(athlete.colour) : undefined;
  const title = athlete?.name ? slipText('head', t, { name: athlete.name, measure: label }) : label;
  return (
    <div className={cls} role="group" aria-label={slipName(athlete, label, t)} style={style} onKeyDown={onKeyDown} data-slip-layout={layout}>
      {layout === 'phone' && <div className="es-grab" aria-hidden="true" />}
      <div className="es-h">
        {athlete?.name && <AthleteAvatar name={athlete.name} colour={athlete.colour} size="sm" />}
        <b>{title}</b>
        {badge}
        <button type="button" className="es-x vh-hit" aria-label={slipText('close', t)} onClick={onClose}>
          <VhIcon name="close" />
        </button>
      </div>
      {measuredOn !== today && (
        <p className="es-for"><VhIcon name="calendar" />{slipText('forDate', t, { date: shortDateYear(measuredOn) })}</p>
      )}
      {children}
    </div>
  );
}
