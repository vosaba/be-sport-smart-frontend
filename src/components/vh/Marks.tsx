import { VhIcon } from './VhIcon';

import './vh.css';

export interface MarkProps {
  label?: string;
  /** Hide from screen readers when the box's own label already says it. */
  decorative?: boolean;
  size?: 'md' | 'lg';
  className?: string;
}

function Mark({ kind, icon, label, decorative, size = 'md', className }: MarkProps & { kind: string; icon: 'check' | 'lock'; label: string }) {
  const cls = ['vh-stamp', `vh-stamp--${kind}`, size === 'lg' && 'vh-stamp--lg', className].filter(Boolean).join(' ');
  const a11y = decorative ? { 'aria-hidden': true as const } : { role: 'img', 'aria-label': label };
  return <span className={cls} {...a11y}><VhIcon name={icon} /></span>;
}

/** The green check stamp: the box is stamped (filled at home). */
export function CheckMark({ label = 'Stamped', ...rest }: MarkProps) {
  return <Mark kind="check" icon="check" label={label} {...rest} />;
}

/** The lock: the value comes from the athlete's profile (age, gender). */
export function LockMark({ label = 'From the profile', ...rest }: MarkProps) {
  return <Mark kind="lock" icon="lock" label={label} {...rest} />;
}
