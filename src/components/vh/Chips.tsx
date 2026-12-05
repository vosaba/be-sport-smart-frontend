import type { ButtonHTMLAttributes, ReactNode } from 'react';

import type { AthleteColour } from '../../theme/vh/tokens';

import { athleteColourStyle } from './athleteColour';
import { type VhIconName, VhIcon } from './VhIcon';

import './vh.css';

export interface FilterChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  pressed: boolean;
  icon?: VhIconName;
  children: ReactNode;
}

/** A toggle chip ("Highlight Mia's sports", "Show positions"). Drawn 36 px tall; the hit area is 44. */
export function FilterChip({ pressed, icon, children, className, type = 'button', ...rest }: FilterChipProps) {
  const cls = ['vh-fchip', 'vh-hit', pressed && 'vh-fchip--on', className].filter(Boolean).join(' ');
  return (
    <button type={type} className={cls} aria-pressed={pressed} {...rest}>
      {icon && <VhIcon name={icon} />}
      {children}
    </button>
  );
}

/** Status of a scorecard box: Home, At a facility, Requested, Measured, Not sure, Didn't test. */
export type BadgeKind = 'home' | 'facility' | 'booked' | 'measured' | 'skipped' | 'dnt';

const BADGES: Record<BadgeKind, { icon: VhIconName; text: string; cls: string }> = {
  home: { icon: 'home', text: 'Home', cls: 'home' },
  facility: { icon: 'facility', text: 'At a facility', cls: 'facility' },
  booked: { icon: 'ticket', text: 'Requested', cls: 'booked' },
  measured: { icon: 'check', text: 'Measured', cls: 'measured' },
  skipped: { icon: 'unknown', text: 'Not sure', cls: 'skipped' },
  dnt: { icon: 'skip', text: 'Didn’t test', cls: 'skipped' },
};

export interface BadgeProps {
  kind: BadgeKind;
  children?: ReactNode;
  className?: string;
}

export function Badge({ kind, children, className }: BadgeProps) {
  const b = BADGES[kind];
  return (
    <span className={['vh-badge', `vh-badge--${b.cls}`, className].filter(Boolean).join(' ')}>
      <VhIcon name={b.icon} />
      {children ?? b.text}
    </span>
  );
}

/** default (e.g. "Placeholder text"), est ("Estimate"), new, plays (with the athlete dot), gold, green. */
export type TagVariant = 'default' | 'est' | 'new' | 'plays' | 'gold' | 'green';

export interface TagProps {
  variant?: TagVariant;
  /** For "plays": the athlete's colour. */
  colour?: AthleteColour;
  children: ReactNode;
  className?: string;
}

export function Tag({ variant = 'default', colour, children, className }: TagProps) {
  const cls = ['vh-tag', variant !== 'default' && `vh-tag--${variant}`, className].filter(Boolean).join(' ');
  return (
    <span className={cls} style={colour ? athleteColourStyle(colour) : undefined}>
      {variant === 'plays' && <i aria-hidden="true" />}
      {children}
    </span>
  );
}
