import type { ButtonHTMLAttributes, CSSProperties, MouseEventHandler, ReactNode } from 'react';

import type { AthleteColour } from '../../theme/vh/tokens';

import { athleteColourStyle } from './athleteColour';
import { initialOf } from './initials';

import './vh.css';

export interface AthleteDotProps {
  colour: AthleteColour;
  /** Only when no name is shown beside the dot: colour is never the only signal. */
  label?: string;
  className?: string;
}

export function AthleteDot({ colour, label, className }: AthleteDotProps) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const };
  return <i className={className ? `vh-kdot ${className}` : 'vh-kdot'} style={athleteColourStyle(colour)} {...a11y} />;
}

export type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';

export interface AthleteAvatarProps {
  name: string;
  colour: AthleteColour;
  /** sm 24, md 30, lg 44, xl 60 px. */
  size?: AvatarSize;
  /** Only when the name is not written beside it. */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/** The athlete's initial on the athlete's colour. */
export function AthleteAvatar({ name, colour, size = 'md', label, className, style }: AthleteAvatarProps) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const };
  const cls = ['vh-av', `vh-av--${size}`, className].filter(Boolean).join(' ');
  return <span className={cls} style={athleteColourStyle(colour, style)} {...a11y}>{initialOf(name)}</span>;
}

export interface AthleteAvatarButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  name: string;
  colour: AthleteColour;
  size?: AvatarSize;
  /** Defaults to "Switch to <name>". */
  label?: string;
}

/** An avatar you tap to switch athlete (phone bar). Drawn at 30 px; the button is 44 x 44. */
export function AthleteAvatarButton({ name, colour, size = 'md', label, className, type = 'button', ...rest }: AthleteAvatarButtonProps) {
  return (
    <button type={type} className={['vh-avbtn', 'vh-hit', className].filter(Boolean).join(' ')} aria-label={label ?? `Switch to ${name}`} {...rest}>
      <AthleteAvatar name={name} colour={colour} size={size} />
    </button>
  );
}

export interface AthleteTabProps {
  name: string;
  colour: AthleteColour;
  age?: number;
  /** The athlete on screen: the raised tab, filled with their colour. */
  active?: boolean;
  /** The aria-current value of the raised tab: 'page' (default), or 'true' where the tab names an athlete or the
   * family rather than a page (the shell's tab row). */
  current?: 'page' | 'true';
  /** Tooltip, e.g. the full name when a long one is cut short. */
  title?: string;
  /** Renders a link; otherwise a button. */
  href?: string;
  onClick?: MouseEventHandler<HTMLElement>;
  className?: string;
}

/** One athlete's tab in the shell's tab row (shell B). */
export function AthleteTab({ name, colour, age, active = false, current = 'page', title, href, onClick, className }: AthleteTabProps) {
  const cls = ['vh-atab', active && 'vh-atab--on', className].filter(Boolean).join(' ');
  const content: ReactNode = (
    <>
      <AthleteAvatar name={name} colour={colour} />
      <b>{name}</b>
      {age !== undefined && <small>{age}</small>}
    </>
  );
  const common = {
    className: cls,
    style: athleteColourStyle(colour),
    'aria-label': age !== undefined ? `${name}, ${age}` : undefined,
    'aria-current': active ? current : undefined,
    title,
    onClick,
  };
  return href ? <a href={href} {...common}>{content}</a> : <button type="button" {...common}>{content}</button>;
}

export interface AthleteTabRowProps {
  children: ReactNode;
  label?: string;
  /** Content at the far end (the Family tab). */
  end?: ReactNode;
  className?: string;
}

/** The cream row under the bar that holds the athlete tabs; the raised tab sits on its bottom rule. */
export function AthleteTabRow({ children, label = 'Athletes', end, className }: AthleteTabRowProps) {
  return (
    <nav className={className ? `vh-atabs ${className}` : 'vh-atabs'} aria-label={label}>
      {children}
      {end && <><span style={{ flex: 1 }} />{end}</>}
    </nav>
  );
}
